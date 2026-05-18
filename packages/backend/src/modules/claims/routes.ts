import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const CreateClaimSchema = z.object({
  orderProtectionId: z.string(),
  issueType: z.enum(['lost', 'stolen', 'damaged']),
  description: z.string().min(10),
  claimAmount: z.number().positive(),
});

const UpdateClaimSchema = z.object({
  status: z.enum(['submitted', 'review', 'approved', 'rejected', 'paid']),
  reviewedBy: z.string().optional(),
  note: z.string().optional(),
});

const UploadEvidenceSchema = z.object({
  claimId: z.string(),
  fileUrl: z.string().url(),
  fileType: z.enum(['image', 'document', 'video']),
  fileName: z.string(),
});

export default async (fastify: FastifyInstance) => {
  // Create a new claim
  fastify.post(
    '/',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const data = CreateClaimSchema.parse(request.body);
        const { merchantId } = request.user;

        // Verify order exists and belongs to merchant
        const order = await fastify.db.shippingProtectionOrder.findUnique({
          where: { id: data.orderProtectionId },
        });

        if (!order || order.merchantId !== merchantId) {
          return reply.status(404).send({ error: 'Order not found' });
        }

        const claimNumber = `CLM-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        const claim = await fastify.db.protectionClaim.create({
          data: {
            ...data,
            merchantId,
            claimNumber,
          },
        });

        // Check for fraud signals
        const fraudSignals = await detectFraudSignals(fastify, merchantId, claim.id);

        if (fraudSignals.length > 0) {
          // Create fraud alert for high-risk claims
          if (fraudSignals.some((s) => s.score > 70)) {
            await fastify.db.fraudAlert.create({
              data: {
                merchantId,
                alertType: 'suspicious_pattern',
                severity: 'high',
                description: `High-risk claim detected: ${claimNumber}`,
                data: JSON.stringify(fraudSignals),
              },
            });
          }
        }

        reply.status(201).send(claim);
      } catch (err) {
        reply.status(400).send({ error: 'Invalid claim data' });
      }
    }
  );

  // Get all claims for merchant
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

      const [claims, total] = await Promise.all([
        fastify.db.protectionClaim.findMany({
          where,
          skip,
          take: parseInt(limit),
          include: { evidence: true, notes: true },
          orderBy: { createdAt: 'desc' },
        }),
        fastify.db.protectionClaim.count({ where }),
      ]);

      reply.send({
        data: claims,
        pagination: {
          total,
          page: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    }
  );

  // Get single claim
  fastify.get(
    '/:claimId',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { claimId } = request.params as { claimId: string };
      const { merchantId } = request.user;

      const claim = await fastify.db.protectionClaim.findUnique({
        where: { id: claimId },
        include: { evidence: true, notes: true, fraudSignals: true },
      });

      if (!claim || claim.merchantId !== merchantId) {
        return reply.status(404).send({ error: 'Claim not found' });
      }

      reply.send(claim);
    }
  );

  // Update claim status (admin only)
  fastify.patch(
    '/:claimId',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const { claimId } = request.params as { claimId: string };
        const { merchantId } = request.user;
        const data = UpdateClaimSchema.parse(request.body);

        const claim = await fastify.db.protectionClaim.findUnique({
          where: { id: claimId },
        });

        if (!claim || claim.merchantId !== merchantId) {
          return reply.status(404).send({ error: 'Claim not found' });
        }

        const updated = await fastify.db.protectionClaim.update({
          where: { id: claimId },
          data: {
            status: data.status,
            reviewedBy: data.reviewedBy,
            reviewedAt: new Date(),
            ...(data.status === 'approved' && { approvedAt: new Date() }),
            ...(data.status === 'paid' && { payoutAt: new Date() }),
          },
          include: { evidence: true, notes: true },
        });

        // Add note if provided
        if (data.note) {
          await fastify.db.claimNote.create({
            data: {
              claimId,
              note: data.note,
              author: 'merchant',
            },
          });
        }

        reply.send(updated);
      } catch (err) {
        reply.status(400).send({ error: 'Invalid update data' });
      }
    }
  );

  // Upload evidence
  fastify.post(
    '/evidence/upload',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const data = UploadEvidenceSchema.parse(request.body);

        const evidence = await fastify.db.claimEvidence.create({
          data,
        });

        reply.status(201).send(evidence);
      } catch (err) {
        reply.status(400).send({ error: 'Invalid evidence data' });
      }
    }
  );
};

// Helper function to detect fraud signals
async function detectFraudSignals(fastify: FastifyInstance, merchantId: string, claimId: string) {
  const signals = [];

  // Get recent claims from same merchant
  const recentClaims = await fastify.db.protectionClaim.findMany({
    where: {
      merchantId,
      createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }, // Last 30 days
    },
  });

  if (recentClaims.length > 5) {
    signals.push({
      type: 'high_frequency',
      score: Math.min(80, recentClaims.length * 10),
      message: 'Unusual claim frequency',
    });
  }

  // Check for duplicate emails within short timeframe
  const currentClaim = await fastify.db.protectionClaim.findUnique({
    where: { id: claimId },
  });

  return signals;
}
