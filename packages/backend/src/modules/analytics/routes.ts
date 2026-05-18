import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export default async (fastify: FastifyInstance) => {
  // Get dashboard overview
  fastify.get(
    '/overview',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;

      // Get key metrics
      const totalOrders = await fastify.db.shippingProtectionOrder.count({
        where: { merchantId },
      });

      const protectedOrders = await fastify.db.shippingProtectionOrder.count({
        where: { merchantId, protectionOpted: true },
      });

      const totalClaims = await fastify.db.protectionClaim.count({
        where: { merchantId },
      });

      const approvedClaims = await fastify.db.protectionClaim.count({
        where: { merchantId, status: 'approved' },
      });

      const totalRevenue = await fastify.db.shippingProtectionOrder.aggregate({
        where: { merchantId },
        _sum: { protectionFee: true },
      });

      const claimPayouts = await fastify.db.protectionClaim.aggregate({
        where: { merchantId, status: 'approved' },
        _sum: { claimAmount: true },
      });

      reply.send({
        totalOrders,
        protectedOrders,
        optInRate: totalOrders > 0 ? (protectedOrders / totalOrders) * 100 : 0,
        totalClaims,
        approvedClaims,
        approvalRate: totalClaims > 0 ? (approvedClaims / totalClaims) * 100 : 0,
        totalRevenue: totalRevenue._sum.protectionFee || 0,
        totalClaimPayouts: claimPayouts._sum.claimAmount || 0,
        profit:
          (totalRevenue._sum.protectionFee || 0) - (claimPayouts._sum.claimAmount || 0),
      });
    }
  );

  // Revenue over time
  fastify.get(
    '/revenue',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;
      const { days = 30 } = request.query as { days?: string };

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days));

      const orders = await fastify.db.shippingProtectionOrder.findMany({
        where: {
          merchantId,
          createdAt: { gte: startDate },
        },
        select: { createdAt: true, protectionFee: true },
      });

      // Group by date and sum fees
      const revenueByDate = orders.reduce(
        (acc, order) => {
          const date = order.createdAt.toISOString().split('T')[0];
          if (!acc[date]) acc[date] = 0;
          acc[date] += order.protectionFee;
          return acc;
        },
        {} as Record<string, number>
      );

      reply.send(revenueByDate);
    }
  );

  // Claims by status
  fastify.get(
    '/claims-by-status',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;

      const statuses = ['submitted', 'review', 'approved', 'rejected', 'paid'];
      const counts = await Promise.all(
        statuses.map((status) =>
          fastify.db.protectionClaim.count({
            where: { merchantId, status },
          })
        )
      );

      const data = statuses.map((status, i) => ({ status, count: counts[i] }));
      reply.send(data);
    }
  );

  // Fraud alerts
  fastify.get(
    '/fraud-alerts',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.user;

      const alerts = await fastify.db.fraudAlert.findMany({
        where: { merchantId, isResolved: false },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      reply.send(alerts);
    }
  );
};
