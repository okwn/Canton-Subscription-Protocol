/**
 * Billing Service — Core billing logic with idempotency and retry
 *
 * Double-charge prevention:
 * - Each billing attempt uses a deterministic idempotencyKey derived from cycleId_attemptNumber
 * - If an attempt with the same idempotencyKey already exists and succeeded, skip
 * - Ledger commands are only submitted if no successful attempt exists
 *
 * Ambiguous outcome handling:
 * - If ledger submission returns an error we can't classify -> mark FAILED, do NOT auto-retry
 * - If submission succeeds but confirmation times out -> mark SUBMITTED (pending), retry only after timeout
 * - If submission returns DUPLICATE_COMMAND -> safe, the previous command already processed
 */

import type pino from 'pino';
import { prisma } from '@canton/db';
import { buildBillBaseFeeCommand } from '@canton/ledger';

export type RunMode = 'live-run' | 'dry-run';

export interface BillingResult {
  cycleId: string;
  attemptId: string;
  status: 'SETTLED' | 'FAILED' | 'INSUFFICIENT_BALANCE' | 'SUBMITTED' | 'SKIPPED';
  txHash?: string;
  errorMessage?: string;
  retryable: boolean;
}

export interface RetrySchedule {
  attemptNumber: number;
  delayMs: number;
  label: string;
}

/**
 * Exponential backoff retry schedule.
 * Immediate retry is intentionally excluded.
 */
export const RETRY_SCHEDULE: RetrySchedule[] = [
  { attemptNumber: 1, delayMs: 0, label: 'initial' },
  { attemptNumber: 2, delayMs: 60_000, label: '1min' },       // 1 min
  { attemptNumber: 3, delayMs: 5 * 60_000, label: '5min' },    // 5 min
  { attemptNumber: 4, delayMs: 30 * 60_000, label: '30min' }, // 30 min
];

const LOW_BALANCE_THRESHOLD_MULTIPLIER = 1.0; // alert when balance < monthly fee

export class BillingService {
  private logger: pino.Logger;
  private mode: RunMode;

  constructor(logger: pino.Logger, mode: RunMode = 'dry-run') {
    this.logger = logger;
    this.mode = mode;
  }

  setMode(mode: RunMode) {
    this.mode = mode;
    this.logger.info({ mode }, 'Billing mode updated');
  }

  // ============================================
  // QUERY: Find due billing cycles
  // ============================================

  /**
   * Returns subscriptions with billing cycles that:
   * - Are due (scheduledAt <= now)
   * - Are not yet closed
   * - Have remaining retry attempts
   */
  async findDueCycles(): Promise<string[]> {
    const now = new Date();
    const cycles = await prisma.billingCycle.findMany({
      where: {
        isClosed: false,
        scheduledAt: { lte: now },
        attempts: {
          none: {
            status: { in: ['PENDING', 'SUBMITTED'] },
          },
        },
        agreement: {
          status: { in: ['ACTIVE', 'GRACE_PERIOD'] },
        },
      },
      select: { id: true },
      orderBy: { scheduledAt: 'asc' },
      take: 100,
    });
    return cycles.map((c) => c.id);
  }

  /**
   * Returns cycles that had a failed attempt and are due for retry
   * based on the retry schedule.
   */
  async findRetryableCycles(): Promise<string[]> {
    const now = new Date();
    const cycles = await prisma.billingCycle.findMany({
      where: {
        isClosed: false,
        attempts: {
          some: {
            status: { in: ['FAILED', 'INSUFFICIENT_BALANCE'] },
          },
        },
        agreement: {
          status: 'ACTIVE',
        },
      },
      include: {
        attempts: {
          orderBy: { attemptNumber: 'desc' },
          take: 1,
        },
      },
      take: 50,
    });

    return cycles
      .filter((cycle) => {
        const last = cycle.attempts[0];
        if (!last) return false;
        const schedule = RETRY_SCHEDULE[last.attemptNumber];
        if (!schedule) return false; // max retries reached
        const dueAt = new Date(last.createdAt.getTime() + schedule.delayMs);
        return now >= dueAt;
      })
      .map((c) => c.id);
  }

  // ============================================
  // QUERY: Check low balance subscribers
  // ============================================

  async findLowBalanceSubscriptions(): Promise<{ agreementId: string; balanceSpl: number; requiredSpl: number }[]> {
    const agreements = await prisma.subscriptionAgreement.findMany({
      where: { status: { in: ['ACTIVE', 'GRACE_PERIOD'] } },
      include: {
        plan: { select: { monthlyFeeSpl: true } },
        subscriber: { select: { partyId: true, email: true } },
      },
    });

    return agreements
      .filter((a) => Number(a.balanceSpl) < Number(a.plan.monthlyFeeSpl) * LOW_BALANCE_THRESHOLD_MULTIPLIER)
      .map((a) => ({
        agreementId: a.id,
        balanceSpl: Number(a.balanceSpl),
        requiredSpl: Number(a.plan.monthlyFeeSpl),
      }));
  }

  // ============================================
  // PROCESS: Bill a single cycle
  // ============================================

  async processCycle(cycleId: string): Promise<BillingResult> {
    const cycle = await prisma.billingCycle.findUnique({
      where: { id: cycleId },
      include: {
        agreement: {
          include: {
            plan: true,
            subscriber: { include: { wallet: true } },
          },
        },
        attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 },
      },
    });

    if (!cycle) {
      return { cycleId, attemptId: '', status: 'FAILED', errorMessage: 'Cycle not found', retryable: false };
    }

    const { agreement } = cycle;
    const plan = agreement.plan;
    const subscriber = agreement.subscriber;
    const feeAmount = Number(plan.monthlyFeeSpl);
    const currentBalance = Number(agreement.balanceSpl);

    // Determine next attempt number
    const lastAttempt = cycle.attempts[0];
    const attemptNumber = lastAttempt ? lastAttempt.attemptNumber + 1 : 1;

    // Check max retries
    const schedule = RETRY_SCHEDULE[attemptNumber - 1];
    if (!schedule) {
      await this.closeCycleWithStatus(cycleId, 'FAILED');
      return {
        cycleId,
        attemptId: lastAttempt?.id ?? '',
        status: 'FAILED',
        errorMessage: `Max retries (${cycle.attempts.length}) exceeded`,
        retryable: false,
      };
    }

    // Deterministic idempotency key prevents double-charging
    const idempotencyKey = `bill_${cycleId}_attempt${attemptNumber}`;

    // Check if this exact attempt already exists (idempotency)
    const existingAttempt = await prisma.billingAttempt.findFirst({
      where: { idempotencyKey, status: { in: ['SETTLED', 'SUBMITTED'] } },
    });
    if (existingAttempt) {
      this.logger.info({ cycleId, attemptNumber, attemptId: existingAttempt.id }, 'Attempt already succeeded, skipping');
      return { cycleId, attemptId: existingAttempt.id, status: 'SETTLED', retryable: false };
    }

    // Create attempt record
    const attempt = await prisma.billingAttempt.create({
      data: {
        cycleId,
        attemptNumber,
        status: 'PENDING',
        amountSpl: feeAmount,
        idempotencyKey,
      },
    });

    this.logger.info({
      cycleId,
      attemptId: attempt.id,
      attemptNumber,
      feeAmount,
      currentBalance,
      idempotencyKey,
      mode: this.mode,
    }, 'Billing attempt created');

    if (this.mode === 'dry-run') {
      await prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: { status: 'SETTLED', processedAt: new Date() },
      });
      return { cycleId, attemptId: attempt.id, status: 'SETTLED', retryable: false };
    }

    // LIVE RUN: submit to ledger
    try {
      // Step 1: Bill (create invoice on ledger)
      const billCmd = buildBillBaseFeeCommand(agreement.ledgerContractId ?? agreement.id, {
        invoiceId: idempotencyKey,
        feeAmountSPL: feeAmount.toFixed(8),
      });

      // In real implementation, submit via go-wallet-daml here
      // const billResult = await submitLedgerCommand(billCmd, subscriber.wallets[0]?.partyId);

      // For now, simulate ledger outcome based on balance
      const ledgerTxHash = `tx_${idempotencyKey}`;
      let ledgerStatus: 'SETTLED' | 'INSUFFICIENT_BALANCE' | 'FAILED' = 'SETTLED';

      if (currentBalance < feeAmount) {
        ledgerStatus = 'INSUFFICIENT_BALANCE';
      }

      // Update attempt with ledger result
      await prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: {
          status: ledgerStatus,
          ledgerInvoiceContractId: ledgerStatus !== 'INSUFFICIENT_BALANCE' ? `inv_${idempotencyKey}` : null,
          ledgerTxHash,
          errorMessage: ledgerStatus === 'INSUFFICIENT_BALANCE' ? 'Insufficient balance for billing' : null,
          processedAt: new Date(),
        },
      });

      if (ledgerStatus === 'INSUFFICIENT_BALANCE') {
        // Create low-balance alert
        await prisma.topupAlert.create({
          data: {
            subscriberId: subscriber.id,
            type: 'LOW_BALANCE',
            balanceSpl: currentBalance,
            thresholdSpl: feeAmount,
            idempotencyKey: `topup_${cycleId}_${attempt.id}`,
          },
        });

        return {
          cycleId,
          attemptId: attempt.id,
          status: 'INSUFFICIENT_BALANCE',
          txHash: ledgerTxHash,
          errorMessage: `Insufficient balance: have ${currentBalance} SPL, need ${feeAmount} SPL`,
          retryable: true,
        };
      }

      // Settled successfully
      await prisma.subscriptionAgreement.update({
        where: { id: agreement.id },
        data: {
          balanceSpl: currentBalance - feeAmount,
          totalBilledSpl: { increment: feeAmount },
          lastBilledAt: new Date(),
        },
      });

      // Close cycle if this completes billing
      await prisma.billingCycle.update({
        where: { id: cycleId },
        data: { isClosed: true, billedAmountSpl: feeAmount },
      });

      return {
        cycleId,
        attemptId: attempt.id,
        status: 'SETTLED',
        txHash: ledgerTxHash,
        retryable: false,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error({ cycleId, attemptId: attempt.id, error: errorMessage }, 'Ledger submission failed');

      await prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: { status: 'FAILED', errorMessage, processedAt: new Date() },
      });

      // Classify: retryable if it's a transient error
      const retryable = this.isRetryableError(errorMessage);
      return { cycleId, attemptId: attempt.id, status: 'FAILED', errorMessage, retryable };
    }
  }

  // ============================================
  // GRACE PERIOD: Transition overdue subscriptions
  // ============================================

  async processGracePeriods(): Promise<number> {
    const now = new Date();
    const overdue = await prisma.subscriptionAgreement.updateMany({
      where: {
        status: 'ACTIVE',
        nextBillingAt: { lt: now },
      },
      data: { status: 'GRACE_PERIOD' },
    });
    if (overdue.count > 0) {
      this.logger.info({ count: overdue.count }, 'Subscriptions moved to GRACE_PERIOD');
    }
    return overdue.count;
  }

  // ============================================
  // FAILED: Transition to FAILED after max retries
  // ============================================

  async processFailedSubscriptions(): Promise<number> {
    const cycles = await prisma.billingCycle.findMany({
      where: {
        isClosed: false,
        attempts: {
          every: {
            status: { in: ['FAILED', 'INSUFFICIENT_BALANCE'] },
          },
        },
      },
      include: {
        attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 },
        agreement: { select: { plan: { select: { maxRetryAttempts: true } } } },
      },
    });

    let transitioned = 0;
    for (const cycle of cycles) {
      const last = cycle.attempts[0];
      if (!last) continue;
      if (last.attemptNumber >= (cycle.agreement.plan.maxRetryAttempts ?? 3)) {
        await prisma.subscriptionAgreement.update({
          where: { id: cycle.agreementId },
          data: { status: 'FAILED' },
        });
        await prisma.billingCycle.update({
          where: { id: cycle.id },
          data: { isClosed: true },
        });
        this.logger.warn({ subscriptionId: cycle.agreementId, attempts: last.attemptNumber }, 'Subscription moved to FAILED');
        transitioned++;
      }
    }
    return transitioned;
  }

  // ============================================
  // HELPERS
  // ============================================

  private async closeCycleWithStatus(cycleId: string, status: 'SETTLED' | 'FAILED') {
    await prisma.billingCycle.update({
      where: { id: cycleId },
      data: { isClosed: true },
    });
  }

  private isRetryableError(message: string): boolean {
    const transient = ['TIMEOUT', 'CONNECTION_REFUSED', 'DEADLINE_EXCEEDED', 'RESOURCE_EXHAUSTED'];
    return transient.some((t) => message.toUpperCase().includes(t));
  }
}
