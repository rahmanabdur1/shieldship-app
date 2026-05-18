import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const CreateOrderSchema = z.object({
  shopifyOrderId: z.string(),
  shopifyOrderNumber: z.number(),
  customerEmail: z.string().email(),
  customerName: z.string(),
  orderTotal: z.number().positive(),
  protectionOpted: z.boolean().default(false),
  trackingNumber: z.string().optional(),
  carrier: z.string().optional(),
});

export default async (fastify: FastifyInstance) => {
  // Create protected order
  fastify.post(
    '/',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const data = CreateOrderSchema.parse(request.body);
        const { merchantId } = request.user;

        // Calculate protection fee
        const merchant = await fastify.db.merchant.findUnique({
          where: { id: merchantId },
        });

        if (!merchant) {
          return reply.status(404).send({ error: 'Merchant not found' });
        }

        const protectionFee =
          merchant.protectionFeeBasis === 'percentage'
            ? (data.orderTotal * merchant.protectionFeeAmount) / 100
            : merchant.protectionFeeAmount;

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30); // 30 day claim window

        const order = await fastify.db.shippingProtectionOrder.create({
          data: {
            ...data,
            merchantId,
            protectionFee,
            expiresAt,
          },
        });

        reply.status(201).send(order);
      } catch (err) {
        reply.status(400).send({ error: 'Invalid order data' });
      }
    }
  );

  // Get all orders for merchant
  fastify.get(
    '/',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;
      const { status, page = 1, limit = 20 } = request.query as {
        status?: string;
        page?: string;
        limit?: string;
      };

      const where: any = { merchantId };
      if (status) where.status = status;

      const skip = (parseInt(page) - 1) * parseInt(limit);

      const [orders, total] = await Promise.all([
        fastify.db.shippingProtectionOrder.findMany({
          where,
          skip,
          take: parseInt(limit),
          include: { claim: true },
          orderBy: { createdAt: 'desc' },
        }),
        fastify.db.shippingProtectionOrder.count({ where }),
      ]);

      reply.send({
        data: orders,
        pagination: {
          total,
          page: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    }
  );

  // Get single order
  fastify.get(
    '/:orderId',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { orderId } = request.params as { orderId: string };
      const { merchantId } = request.user;

      const order = await fastify.db.shippingProtectionOrder.findUnique({
        where: { id: orderId },
        include: { claim: true },
      });

      if (!order || order.merchantId !== merchantId) {
        return reply.status(404).send({ error: 'Order not found' });
      }

      reply.send(order);
    }
  );

  // Update order
  fastify.patch(
    '/:orderId',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { orderId } = request.params as { orderId: string };
      const { merchantId } = request.user;

      const order = await fastify.db.shippingProtectionOrder.findUnique({
        where: { id: orderId },
      });

      if (!order || order.merchantId !== merchantId) {
        return reply.status(404).send({ error: 'Order not found' });
      }

      const updated = await fastify.db.shippingProtectionOrder.update({
        where: { id: orderId },
        data: request.body,
        include: { claim: true },
      });

      reply.send(updated);
    }
  );
};
