import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import Stripe from 'stripe';
import { z } from 'zod';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2023-10-16',
});

const SubscriptionSchema = z.object({
  priceId: z.string(),
});

export default async (fastify: FastifyInstance) => {
  // Create/update subscription
  fastify.post(
    '/subscribe',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const { priceId } = SubscriptionSchema.parse(request.body);
        const { merchantId } = request.user;

        const merchant = await fastify.db.merchant.findUnique({
          where: { id: merchantId },
          include: { billingAccount: true },
        });

        if (!merchant) {
          return reply.status(404).send({ error: 'Merchant not found' });
        }

        let stripeCustomerId = merchant.billingAccount?.stripeCustomerId;

        // Create customer if doesn't exist
        if (!stripeCustomerId) {
          const customer = await stripe.customers.create({
            email: merchant.email,
            metadata: { merchantId },
          });
          stripeCustomerId = customer.id;
        }

        // Create subscription
        const subscription = await stripe.subscriptions.create({
          customer: stripeCustomerId,
          items: [{ price: priceId }],
          payment_behavior: 'default_incomplete',
          payment_settings: { save_default_payment_method: 'on_subscription' },
          expand: ['latest_invoice.payment_intent'],
        });

        // Upsert billing account
        await fastify.db.billingAccount.upsert({
          where: { merchantId },
          update: {
            stripeCustomerId,
            subscriptionId: subscription.id,
            subscriptionStatus: subscription.status,
          },
          create: {
            merchantId,
            stripeCustomerId,
            subscriptionId: subscription.id,
            subscriptionStatus: subscription.status,
          },
        });

        reply.send({
          subscriptionId: subscription.id,
          clientSecret: (
            subscription.latest_invoice as any
          )?.payment_intent?.client_secret,
        });
      } catch (err) {
        fastify.log.error(err);
        reply.status(400).send({ error: 'Subscription creation failed' });
      }
    }
  );

  // Get billing info
  fastify.get(
    '/info',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;

      const billing = await fastify.db.billingAccount.findUnique({
        where: { merchantId },
        include: { invoices: { orderBy: { createdAt: 'desc' }, take: 10 } },
      });

      if (!billing) {
        return reply.status(404).send({ error: 'Billing account not found' });
      }

      reply.send(billing);
    }
  );

  // Get invoices
  fastify.get(
    '/invoices',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;

      const invoices = await fastify.db.invoice.findMany({
        where: {
          billingAccount: { merchantId },
        },
        orderBy: { createdAt: 'desc' },
      });

      reply.send(invoices);
    }
  );

  // Stripe webhook handler
  fastify.post('/webhook', async (request: FastifyRequest, reply: FastifyReply) => {
    const sig = request.headers['stripe-signature'] as string;

    try {
      const event = stripe.webhooks.constructEvent(
        JSON.stringify(request.body),
        sig,
        process.env.STRIPE_WEBHOOK_SECRET || ''
      );

      switch (event.type) {
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted':
          const subscription = event.data.object as any;
          await fastify.db.billingAccount.update({
            where: { stripeCustomerId: subscription.customer },
            data: { subscriptionStatus: subscription.status },
          });
          break;

        case 'invoice.payment_succeeded':
          const invoice = event.data.object as any;
          await fastify.db.invoice.update({
            where: { stripeInvoiceId: invoice.id },
            data: { status: 'paid', paidAt: new Date() },
          });
          break;
      }

      reply.send({ received: true });
    } catch (err) {
      fastify.log.error(err);
      reply.status(400).send({ error: 'Webhook error' });
    }
  });
};
