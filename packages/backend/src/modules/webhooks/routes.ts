import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';

export default async (fastify: FastifyInstance) => {
  // Middleware to verify Shopify webhook signature
  const verifyShopifyWebhook = (
    request: FastifyRequest,
    reply: FastifyReply,
    done: Function
  ) => {
    const hmac = request.headers['x-shopify-hmac-sha256'] as string;
    const topic = request.headers['x-shopify-topic'] as string;
    const shopId = request.headers['x-shopify-shop-id'] as string;

    const body = JSON.stringify(request.body);
    const hash = crypto
      .createHmac('sha256', process.env.SHOPIFY_API_SECRET || '')
      .update(body, 'utf8')
      .digest('base64');

    if (hash !== hmac) {
      reply.status(401).send({ error: 'Unauthorized' });
      return;
    }

    done();
  };

  // Handle order.created webhook
  fastify.post(
    '/orders/create',
    { onRequest: [verifyShopifyWebhook] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const payload = request.body as any;
        const shopId = request.headers['x-shopify-shop-id'] as string;

        const merchant = await fastify.db.merchant.findUnique({
          where: { shopifyShopId: shopId },
        });

        if (!merchant) {
          return reply.status(404).send({ error: 'Merchant not found' });
        }

        // Log webhook event
        await fastify.db.webhookEvent.create({
          data: {
            merchantId: merchant.id,
            eventType: 'order.created',
            shopifyEventId: payload.id.toString(),
            payload: JSON.stringify(payload),
          },
        });

        // Enqueue job for processing
        // await orderCreatedQueue.add(payload);

        reply.status(200).send({ success: true });
      } catch (err) {
        fastify.log.error(err);
        reply.status(500).send({ error: 'Internal server error' });
      }
    }
  );

  // Handle order.fulfilled webhook
  fastify.post(
    '/orders/fulfilled',
    { onRequest: [verifyShopifyWebhook] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const payload = request.body as any;
        const shopId = request.headers['x-shopify-shop-id'] as string;

        const merchant = await fastify.db.merchant.findUnique({
          where: { shopifyShopId: shopId },
        });

        if (!merchant) {
          return reply.status(404).send({ error: 'Merchant not found' });
        }

        // Log webhook event
        await fastify.db.webhookEvent.create({
          data: {
            merchantId: merchant.id,
            eventType: 'order.fulfilled',
            shopifyEventId: payload.id.toString(),
            payload: JSON.stringify(payload),
          },
        });

        reply.status(200).send({ success: true });
      } catch (err) {
        fastify.log.error(err);
        reply.status(500).send({ error: 'Internal server error' });
      }
    }
  );

  // Handle app uninstalled webhook
  fastify.post(
    '/app/uninstalled',
    { onRequest: [verifyShopifyWebhook] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const shopId = request.headers['x-shopify-shop-id'] as string;

        const merchant = await fastify.db.merchant.update({
          where: { shopifyShopId: shopId },
          data: { isActive: false },
        });

        reply.status(200).send({ success: true });
      } catch (err) {
        fastify.log.error(err);
        reply.status(500).send({ error: 'Internal server error' });
      }
    }
  );

  // Health check for webhooks
  fastify.get('/health', async (request, reply) => {
    reply.send({ status: 'ok' });
  });
};
