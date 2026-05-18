import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const AdminAuthSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const MerchantSearchSchema = z.object({
  query: z.string().optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

// Middleware for admin authentication
const requireAdmin = async (
  request: FastifyRequest,
  reply: FastifyReply
) => {
  try {
    await request.jwtVerify();
    // In real app, check if user is admin
  } catch (err) {
    reply.status(401).send({ error: 'Unauthorized' });
  }
};

export default async (fastify: FastifyInstance) => {
  // Admin login
  fastify.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { email, password } = AdminAuthSchema.parse(request.body);

      const admin = await fastify.db.adminUser.findUnique({
        where: { email },
      });

      if (!admin || !(await comparePasswords(password, admin.passwordHash))) {
        return reply.status(401).send({ error: 'Invalid credentials' });
      }

      // Update last login
      await fastify.db.adminUser.update({
        where: { id: admin.id },
        data: { lastLogin: new Date() },
      });

      const token = fastify.jwt.sign({ userId: admin.id, role: admin.role }, {
        expiresIn: '24h',
      });

      reply.send({ token, admin });
    } catch (err) {
      reply.status(400).send({ error: 'Login failed' });
    }
  });

  // Get all merchants
  fastify.get(
    '/merchants',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { query, page = '1', limit = '20' } = MerchantSearchSchema.parse(
        request.query
      );

      const where: any = {};
      if (query) {
        where.OR = [
          { shopName: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
        ];
      }

      const skip = (parseInt(page) - 1) * parseInt(limit);

      const [merchants, total] = await Promise.all([
        fastify.db.merchant.findMany({
          where,
          skip,
          take: parseInt(limit),
          include: { billingAccount: true, _count: { select: { orders: true, claims: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        fastify.db.merchant.count({ where }),
      ]);

      reply.send({
        data: merchants,
        pagination: {
          total,
          page: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    }
  );

  // Get merchant details
  fastify.get(
    '/merchants/:merchantId',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.params as { merchantId: string };

      const merchant = await fastify.db.merchant.findUnique({
        where: { id: merchantId },
        include: {
          settings: true,
          billingAccount: true,
          _count: { select: { orders: true, claims: true } },
        },
      });

      if (!merchant) {
        return reply.status(404).send({ error: 'Merchant not found' });
      }

      reply.send(merchant);
    }
  );

  // Deactivate merchant
  fastify.patch(
    '/merchants/:merchantId/deactivate',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { merchantId } = request.params as { merchantId: string };

      const merchant = await fastify.db.merchant.update({
        where: { id: merchantId },
        data: { isActive: false },
      });

      reply.send(merchant);
    }
  );

  // Get global analytics
  fastify.get(
    '/analytics',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const totalMerchants = await fastify.db.merchant.count();
      const activeMerchants = await fastify.db.merchant.count({
        where: { isActive: true },
      });

      const totalOrders = await fastify.db.shippingProtectionOrder.count();
      const totalClaims = await fastify.db.protectionClaim.count();
      const approvedClaims = await fastify.db.protectionClaim.count({
        where: { status: 'approved' },
      });

      const totalRevenue = await fastify.db.shippingProtectionOrder.aggregate({
        _sum: { protectionFee: true },
      });

      reply.send({
        merchants: { total: totalMerchants, active: activeMerchants },
        orders: totalOrders,
        claims: { total: totalClaims, approved: approvedClaims },
        revenue: totalRevenue._sum.protectionFee || 0,
      });
    }
  );

  // Get fraud alerts
  fastify.get(
    '/fraud-alerts',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const alerts = await fastify.db.fraudAlert.findMany({
        where: { isResolved: false },
        include: { merchant: { select: { shopName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      reply.send(alerts);
    }
  );

  // Resolve fraud alert
  fastify.patch(
    '/fraud-alerts/:alertId/resolve',
    { onRequest: [requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { alertId } = request.params as { alertId: string };

      const alert = await fastify.db.fraudAlert.update({
        where: { id: alertId },
        data: { isResolved: true, resolvedAt: new Date() },
      });

      reply.send(alert);
    }
  );
};

// Helper to compare passwords (use bcrypt in production)
async function comparePasswords(plain: string, hash: string): Promise<boolean> {
  // Simplified - use bcrypt in production
  return plain === hash;
}
