import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const InstallSchema = z.object({
  shop: z.string().url(),
});

const CallbackSchema = z.object({
  code: z.string(),
  hmac: z.string(),
  shop: z.string(),
  timestamp: z.string(),
  state: z.string(),
});

export default async (fastify: FastifyInstance) => {
  // Install endpoint - redirect to Shopify OAuth
  fastify.post('/install', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { shop } = InstallSchema.parse(request.body);
      
      const nonce = require('crypto').randomBytes(16).toString('hex');
      const redirectUrl = new URL('https://shopify.com/admin/oauth/authorize');
      
      redirectUrl.searchParams.append('client_id', process.env.SHOPIFY_API_KEY || '');
      redirectUrl.searchParams.append('scope', 'write_orders,read_orders,write_analytics,read_analytics');
      redirectUrl.searchParams.append('redirect_uri', `${process.env.APP_URL}/api/auth/callback`);
      redirectUrl.searchParams.append('state', nonce);
      
      reply.redirect(redirectUrl.toString());
    } catch (err) {
      reply.status(400).send({ error: 'Invalid shop' });
    }
  });

  // OAuth callback
  fastify.get('/callback', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { code, hmac, shop, timestamp, state } = CallbackSchema.parse(request.query);
      
      // Verify HMAC
      const crypto = require('crypto');
      const message = Object.entries(request.query as Record<string, string>)
        .filter(([key]) => key !== 'hmac')
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}=${value}`)
        .join('&');
      
      const hash = crypto
        .createHmac('sha256', process.env.SHOPIFY_API_SECRET || '')
        .update(message, 'utf8')
        .digest('base64');
      
      if (hash !== hmac) {
        return reply.status(401).send({ error: 'Invalid HMAC' });
      }
      
      // Exchange code for access token (simplified)
      // In production, make actual HTTP request to Shopify
      const merchant = await fastify.db.merchant.upsert({
        where: { shopifyShopId: shop },
        update: { updatedAt: new Date() },
        create: {
          shopifyShopId: shop,
          shopName: shop,
          shopUrl: `https://${shop}`,
          email: 'merchant@example.com',
          shopifyAccessToken: code, // In production, exchange code for real token
        },
      });
      
      const token = fastify.jwt.sign({ merchantId: merchant.id }, { expiresIn: '7d' });
      
      reply.redirect(`${process.env.FRONTEND_URL}/dashboard?token=${token}`);
    } catch (err) {
      reply.status(400).send({ error: 'OAuth callback failed' });
    }
  });

  // Verify JWT token
  fastify.post<{ Body: { token: string } }>('/verify', async (request, reply) => {
    try {
      const { token } = z.object({ token: z.string() }).parse(request.body);
      const decoded = fastify.jwt.verify(token);
      reply.send({ valid: true, decoded });
    } catch (err) {
      reply.status(401).send({ valid: false, error: 'Invalid token' });
    }
  });

  // Get current merchant info
  fastify.get('/me', { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const merchant = await fastify.db.merchant.findUnique({
      where: { id: request.user.merchantId },
      include: { settings: true, billingAccount: true },
    });
    
    reply.send(merchant);
  });
};
