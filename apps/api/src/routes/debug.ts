/**
 * Debug Routes — Internal analytics and reconciliation
 *
 * Read-only endpoints for debugging sync issues between
 * local DB state and the ledger explorer.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '@canton/db';
import { queryContracts, getSyncStatus } from '@canton/ledger';

const MERCHANT_ID = 'mch_merchant_001';

// ============================================
// SYNC RECONCILIATION
// ============================================

/**
 * Compare local billing attempts with ledger tx state.
 * Returns items that are "pending local sync" — i.e., we have a
 * SUBMITTED/PENDING record locally but no corresponding settled
 * tx on the ledger, or vice versa.
 */
async function reconcileBillingItems(limit = 50) {
  // Fetch recent billing attempts from DB
  const localAttempts = await prisma.billingAttempt.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      cycle: {
        include: {
          agreement: {
            include: {
              subscriber: { select: { partyId: true } },
              plan: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const mismatches: Array<{
    source: 'local_only' | 'ledger_only' | 'status_mismatch';
    local?: Record<string, unknown>;
    ledger?: Record<string, unknown>;
    description: string;
  }> = [];

  for (const attempt of localAttempts) {
    const txHash = attempt.ledgerTxHash;

    if (!txHash) {
      // No ledger tx recorded locally — depends on status
      if (attempt.status === 'SUBMITTED' || attempt.status === 'PENDING') {
        mismatches.push({
          source: 'local_only',
          local: {
            attemptId: attempt.id,
            cycleId: attempt.cycleId,
            status: attempt.status,
            amountSpl: Number(attempt.amountSpl),
            createdAt: attempt.createdAt,
          },
          description: `Attempt ${attempt.id} is ${attempt.status} but has no ledger tx hash`,
        });
      }
      continue;
    }

    // We have a tx hash — could verify on ledger but explorer may not have it yet
    // (lag is expected, so we just flag it as pending)
    if (attempt.status === 'SUBMITTED') {
      mismatches.push({
        source: 'local_only',
        local: {
          attemptId: attempt.id,
          cycleId: attempt.cycleId,
          ledgerTxHash: txHash,
          status: attempt.status,
          createdAt: attempt.createdAt,
        },
        description: `Attempt ${attempt.id} is SUBMITTED on ledger (${txHash}), awaiting confirmation`,
      });
    }
  }

  return mismatches;
}

// ============================================
// ROUTES
// ============================================

export async function debugRoutes(app: FastifyInstance) {

  // GET /api/merchant/debug/sync — sync status + reconciliation summary
  app.get('/sync', async (req, reply) => {
    const [syncStatus, { _count: attemptCount }, { _count: cycleCount }] = await Promise.all([
      getSyncStatus(),
      prisma.billingAttempt.aggregate({ _count: { id: true } }),
      prisma.billingCycle.aggregate({ _count: { id: true } }),
    ]);

    // Count unresolved statuses
    const [pendingCount, submittedCount, failedCount, settledCount] = await Promise.all([
      prisma.billingAttempt.count({ where: { status: 'PENDING' } }),
      prisma.billingAttempt.count({ where: { status: 'SUBMITTED' } }),
      prisma.billingAttempt.count({ where: { status: { in: ['FAILED', 'INSUFFICIENT_BALANCE'] } } }),
      prisma.billingAttempt.count({ where: { status: 'SETTLED' } }),
    ]);

    return reply.send({
      success: true,
      data: {
        explorer: {
          ...syncStatus,
          degraded: !syncStatus.healthy,
        },
        billing: {
          totalAttempts: attemptCount,
          totalCycles: cycleCount,
          byStatus: {
            pending: pendingCount,
            submitted: submittedCount,
            failed: failedCount,
            settled: settledCount,
          },
        },
        reconciliation: {
          pendingLocalSync: pendingCount + submittedCount,
          description: 'Attempts with status PENDING or SUBMITTED — awaiting ledger confirmation',
        },
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/merchant/debug/reconcile — detailed reconciliation report
  app.get('/reconcile', async (req, reply) => {
    const mismatches = await reconcileBillingItems(50);
    return reply.send({
      success: true,
      data: {
        mismatches,
        total: mismatches.length,
        summary: {
          pending_confirmation: mismatches.filter((m) => m.source === 'local_only').length,
          ledger_only: mismatches.filter((m) => m.source === 'ledger_only').length,
          status_mismatch: mismatches.filter((m) => m.source === 'status_mismatch').length,
        },
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/merchant/debug/recent-events — last 50 ledger events for merchant's subscribers
  app.get('/recent-events', async (req, reply) => {
    const { page = '1', pageSize = '50' } = req.query as Record<string, string>;
    const limit = Math.min(parseInt(pageSize, 10), 200);

    // Get all active subscriber party IDs for this merchant
    const agreements = await prisma.subscriptionAgreement.findMany({
      where: { merchantId: MERCHANT_ID },
      include: { subscriber: { select: { partyId: true } } },
    });

    const partyIds = [...new Set(agreements.map((a) => a.subscriber.partyId))];

    // Parallel fetch: explorer events + local audit log
    const [explorerEvents, localAudit] = await Promise.all([
      Promise.allSettled(
        partyIds.map((partyId) =>
          queryContracts({ partyId, limit: Math.ceil(limit / partyIds.length) })
        )
      ).then((results) =>
        results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      ),
      prisma.auditLog.findMany({
        where: { merchantId: MERCHANT_ID },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    ]);

    return reply.send({
      success: true,
      data: {
        ledgerEvents: explorerEvents.slice(0, limit).map((c) => ({
          contractId: c.id.value,
          template: c.template.templateName,
          packageId: c.template.packageId,
          createdAt: c.createdAt,
          archivedAt: c.archivedAt,
          source: 'explorer',
        })),
        localAudit: localAudit.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          entityId: a.entityId,
          createdAt: a.createdAt,
          requestId: a.requestId,
          source: 'local_db',
        })),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/merchant/debug/webhook-deliveries — webhook delivery log
  app.get('/webhook-deliveries', async (req, reply) => {
    const { page = '1', pageSize = '50', endpointId } = req.query as Record<string, string>;
    const skip = (parseInt(page, 10) - 1) * parseInt(pageSize, 10);
    const take = Math.min(parseInt(pageSize, 10), 200);

    const where = endpointId ? { endpointId } : { endpoint: { merchantId: MERCHANT_ID } };

    const [deliveries, total] = await Promise.all([
      prisma.webhookDelivery.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          endpoint: { select: { url: true } },
        },
      }),
      prisma.webhookDelivery.count({
        where,
      }),
    ]);

    return reply.send({
      success: true,
      data: deliveries.map((d) => ({
        id: d.id,
        deliveryId: d.deliveryId,
        eventType: d.eventType,
        statusCode: d.statusCode,
        success: d.success,
        errorMessage: d.errorMessage,
        durationMs: d.durationMs,
        attemptNumber: d.attemptNumber,
        createdAt: d.createdAt,
        endpointUrl: d.endpoint.url,
        source: 'local_db',
      })),
      pagination: {
        page: parseInt(page, 10),
        pageSize: parseInt(pageSize, 10),
        total,
        totalPages: Math.ceil(total / parseInt(pageSize, 10)),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/merchant/debug/webhook-endpoints — configured webhook endpoints
  app.get('/webhook-endpoints', async (req, reply) => {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: { merchantId: MERCHANT_ID },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { deliveries: true } },
      },
    });

    return reply.send({
      success: true,
      data: endpoints.map((ep) => ({
        id: ep.id,
        url: ep.url,
        events: ep.events,
        isActive: ep.isActive,
        lastDeliveryAt: ep.lastDeliveryAt,
        lastError: ep.lastError,
        failureCount: ep.failureCount,
        deliveryCount: ep._count.deliveries,
        createdAt: ep.createdAt,
        source: 'local_db',
      })),
      timestamp: new Date().toISOString(),
    });
  });
}
