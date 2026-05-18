import Fastify from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import { PrismaClient } from '@prisma/client';
import pino from 'pino';

import authRoutes from './modules/auth/routes.js';
import claimsRoutes from './modules/claims/routes.js';
import ordersRoutes from './modules/orders/routes.js';
import webhooksRoutes from './modules/webhooks/routes.js';
import analyticsRoutes from './modules/analytics/routes.js';
import billingRoutes from './modules/billing/routes.js';
import adminRoutes from './modules/admin/routes.js';

const logger = pino({
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
    },
  },
});

const fastify = Fastify({
  logger: logger,
});

const prisma = new PrismaClient();

// ============ PLUGINS ============
fastify.register(fastifyHelmet);
fastify.register(fastifyCors, {
  origin: process.env.CORS_ORIGINS?.split(',') || '*',
  credentials: true,
});
fastify.register(fastifyRateLimit, {
  max: 100,
  timeWindow: '15 minutes',
});
fastify.register(fastifyJwt, {
  secret: process.env.JWT_SECRET || 'dev-secret',
});

// ============ DECORATORS ============
fastify.decorate('db', prisma);

// ============ HOOKS ============
fastify.addHook('onRequest', async (request, reply) => {
  request.db = prisma;
});

// ============ HEALTH CHECK ============
fastify.get('/health', async (request, reply) => {
  return { status: 'ok', timestamp: new Date().toISOString() };
});

// ============ ROUTES ============
fastify.register(authRoutes, { prefix: '/api/auth' });
fastify.register(claimsRoutes, { prefix: '/api/claims' });
fastify.register(ordersRoutes, { prefix: '/api/orders' });
fastify.register(webhooksRoutes, { prefix: '/api/webhooks' });
fastify.register(analyticsRoutes, { prefix: '/api/analytics' });
fastify.register(billingRoutes, { prefix: '/api/billing' });
fastify.register(adminRoutes, { prefix: '/api/admin' });

// ============ ERROR HANDLER ============
fastify.setErrorHandler((error, request, reply) => {
  logger.error(error);
  if (error.statusCode === 429) {
    reply.status(429).send({ error: 'Too many requests' });
  } else {
    reply.status(error.statusCode || 500).send({
      error: error.message || 'Internal server error',
      code: error.code || 'INTERNAL_ERROR',
    });
  }
});

// ============ STARTUP ============
const start = async () => {
  try {
    await fastify.listen({ port: parseInt(process.env.PORT || '3001'), host: '0.0.0.0' });
    logger.info('Server running on http://localhost:3001');
  } catch (err) {
    logger.error(err);
    process.exit(1);
  }
};

// ============ GRACEFUL SHUTDOWN ============
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await fastify.close();
  await prisma.$disconnect();
  process.exit(0);
});

start();

export default fastify;
