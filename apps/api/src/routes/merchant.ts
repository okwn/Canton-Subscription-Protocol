import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import { z } from 'zod';

const MERCHANT_ID = 'mch_merchant_001';

export async function merchantDashboardRoutes(app: FastifyInstance) {
  // ============================================
  // DASHBOARD SUMMARY
  // ====================================

  app.get('/dashboard', async (req, reply) => {
    const [
      activeAgreements,
      totalSubscribers,
      failedBillingCount,
      lowBalanceAlerts,
      recentBillings,
      topPlans,
    ] = await Promise.all([
      // Active agreements count
      prisma.subscriptionAgreement.count({
        where: { merchantId: MERCHANT_ID, status: 'ACTIVE' },
      }),

      // Total subscribers (unique)
      prisma.subscriptionAgreement.groupBy({
        by: ['subscriberId'],
        where: { merchantId: MERCHANT_ID },
        _count: true,
      }),

      // Failed billing attempts in last 30 days
      prisma.billingAttempt.count({
        where: {
          status: { in: ['FAILED', 'INSUFFICIENT_BALANCE'] },
          createdAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
      }),

      // Subscribers with low balance (< 1 month fee)
      prisma.subscriptionAgreement.findMany({
        where: {
          merchantId: MERCHANT_ID,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          balanceSpl: true,
          plan: { select: { monthlyFeeSpl: true } },
          subscriber: {
            select: { partyId: true, email: true },
          },
        },
      }),

      // Recent billing cycles (last 10)
      prisma.billingCycle.findMany({
        where: {
          agreement: { merchantId: MERCHANT_ID },
        },
        orderBy: { scheduledAt: 'desc' },
        take: 10,
        include: {
          agreement: {
            include: {
              subscriber: { select: { partyId: true, email: true } },
              plan: { select: { name: true, monthlyFeeSpl: true } },
            },
          },
          attempts: {
            orderBy: { attemptNumber: 'desc' },
            take: 1,
          },
        },
      }),

      // Top plans by subscriber count
      prisma.subscriptionPlan.findMany({
        where: { merchantId: MERCHANT_ID, status: 'ACTIVE' },
        select: {
          id: true,
          name: true,
          slug: true,
          monthlyFeeSpl: true,
          _count: { select: { agreements: true } },
        },
        orderBy: { agreements: { _count: 'desc' } },
        take: 5,
      }),
    ]);

    // Calculate MRR
    const activePlans = await prisma.subscriptionAgreement.findMany({
      where: { merchantId: MERCHANT_ID, status: 'ACTIVE' },
      include: { plan: { select: { monthlyFeeSpl: true } } },
    });
    const mrrSpl = activePlans.reduce(
      (sum, a) => sum + Number(a.plan.monthlyFeeSpl),
      0
    );

    // Low balance alerts - use the query result which includes subscriber
    const lowBalanceAlertData = lowBalanceAlerts;

    // Failed billing in recent cycles
    const recentFailedCount = recentBillings.filter(
      (c) => c.attempts[0]?.status === 'FAILED' || c.attempts[0]?.status === 'INSUFFICIENT_BALANCE'
    ).length;

    return reply.send({
      success: true,
      data: {
        summary: {
          activeSubscriptions: activeAgreements,
          totalSubscribers: totalSubscribers.length,
          mrrSpl,
          failedBillingLast30Days: failedBillingCount,
          lowBalanceAlertCount: lowBalanceAlertData.length,
        },
        lowBalanceAlerts: lowBalanceAlertData.slice(0, 5).map((a) => ({
          agreementId: a.id,
          subscriberPartyId: a.subscriber.partyId,
          subscriberEmail: a.subscriber.email,
          currentBalanceSpl: Number(a.balanceSpl),
          monthlyFeeSpl: Number(a.plan.monthlyFeeSpl),
          shortfallSpl: Number(a.plan.monthlyFeeSpl) - Number(a.balanceSpl),
        })),
        recentBillings: recentBillings.map((c) => ({
          id: c.id,
          subscriberPartyId: c.agreement.subscriber.partyId,
          planName: c.agreement.plan.name,
          amountSpl: Number(c.amountSpl),
          scheduledAt: c.scheduledAt,
          status: c.attempts[0]?.status ?? (c.isClosed ? 'CLOSED' : 'PENDING'),
          errorMessage: c.attempts[0]?.errorMessage,
        })),
        topPlans: topPlans.map((p) => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          subscriberCount: p._count.agreements,
          monthlyFeeSpl: Number(p.monthlyFeeSpl),
        })),
      },
      timestamp: new Date().toISOString(),
    });
  });
}
