import { EventEmitter } from 'events';
import type pino from 'pino';
import type { BillingResult } from './billing';
import { BillingService, type RunMode } from './billing';

interface SchedulerOptions {
  intervalMs: number;
}

interface BillingCycleStart {
  cycleId: string;
  timestamp: string;
}

interface BillingCycleComplete {
  cycleId: string;
  processed: number;
  failed: number;
  skipped: number;
  durationMs: number;
}

interface BillingAttemptEvent {
  cycleId: string;
  attemptId: string;
  status: BillingResult['status'];
  errorMessage?: string;
}

export class BillingScheduler extends EventEmitter {
  private logger: pino.Logger;
  private billingService: BillingService;
  private intervalMs: number;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private running: boolean = false;
  private lastCycleTime: string | null = null;
  private cycleCounter: number = 0;

  constructor(logger: pino.Logger, mode: RunMode = 'dry-run', options: SchedulerOptions) {
    super();
    this.logger = logger;
    this.billingService = new BillingService(logger, mode);
    this.intervalMs = options.intervalMs;
  }

  /**
   * Switch between dry-run and live-run modes without restarting.
   */
  setMode(mode: RunMode): void {
    this.billingService.setMode(mode);
    this.logger.info({ mode }, 'Scheduler billing mode updated');
  }

  start(): void {
    if (this.running) {
      this.logger.warn('Scheduler already running');
      return;
    }

    this.running = true;
    this.intervalId = setInterval(() => this.runBillingCycle(), this.intervalMs);

    this.logger.info({ intervalMs: this.intervalMs }, 'Billing scheduler started');
  }

  stop(): void {
    if (!this.running) {
      return;
    }

    this.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.logger.info('Billing scheduler stopped');
  }

  isRunning(): boolean {
    return this.running;
  }

  getLastCycleTime(): string | null {
    return this.lastCycleTime;
  }

  /**
   * Process due cycles, retryable cycles, grace period transitions,
   * and failed subscription transitions in one logical billing run.
   */
  async runBillingCycle(): Promise<void> {
    const cycleId = `cycle_${++this.cycleCounter}_${Date.now()}`;
    const startTime = Date.now();

    this.emit('billing:cycle:start', {
      cycleId,
      timestamp: new Date().toISOString(),
    } satisfies BillingCycleStart);

    this.logger.info({ cycleId }, 'Starting billing cycle');

    let processed = 0;
    let failed = 0;
    let skipped = 0;

    try {
      // 1. Transition overdue subscriptions to grace period
      const graceCount = await this.billingService.processGracePeriods();
      if (graceCount > 0) {
        this.logger.info({ count: graceCount }, 'Subscriptions moved to grace period');
      }

      // 2. Process due cycles (initial billing attempts)
      const dueCycleIds = await this.billingService.findDueCycles();
      this.logger.debug({ count: dueCycleIds.length }, 'Found due billing cycles');

      for (const cycleId of dueCycleIds) {
        const result = await this.processCycle(cycleId);
        if (result.status === 'SETTLED' || result.status === 'SUBMITTED') {
          processed++;
        } else if (result.status === 'SKIPPED') {
          skipped++;
        } else {
          failed++;
        }
      }

      // 3. Process retryable cycles (failed attempts due for retry)
      const retryableCycleIds = await this.billingService.findRetryableCycles();
      this.logger.debug({ count: retryableCycleIds.length }, 'Found retryable cycles');

      for (const cycleId of retryableCycleIds) {
        const result = await this.processCycle(cycleId);
        if (result.status === 'SETTLED' || result.status === 'SUBMITTED') {
          processed++;
        } else if (result.status === 'SKIPPED') {
          skipped++;
        } else {
          failed++;
        }
      }

      // 4. Transition max-retry subscriptions to FAILED
      const failedCount = await this.billingService.processFailedSubscriptions();
      if (failedCount > 0) {
        this.logger.warn({ count: failedCount }, 'Subscriptions moved to FAILED after max retries');
      }

    } catch (err) {
      this.logger.error({ err }, 'Error in billing cycle');
    }

    const durationMs = Date.now() - startTime;
    this.lastCycleTime = new Date().toISOString();

    this.emit('billing:cycle:complete', {
      cycleId,
      processed,
      failed,
      skipped,
      durationMs,
    } satisfies BillingCycleComplete);
  }

  private async processCycle(cycleId: string): Promise<BillingResult> {
    try {
      const result = await this.billingService.processCycle(cycleId);

      this.emit('billing:attempt', {
        cycleId,
        attemptId: result.attemptId,
        status: result.status,
        errorMessage: result.errorMessage,
      } satisfies BillingAttemptEvent);

      if (result.status === 'SETTLED') {
        this.logger.info(
          { cycleId, attemptId: result.attemptId, txHash: result.txHash },
          'Billing cycle settled'
        );
      } else if (result.status === 'INSUFFICIENT_BALANCE') {
        this.logger.warn(
          { cycleId, attemptId: result.attemptId, errorMessage: result.errorMessage },
          'Billing cycle failed due to insufficient balance'
        );
      } else if (result.status === 'FAILED') {
        this.logger.error(
          { cycleId, attemptId: result.attemptId, errorMessage: result.errorMessage, retryable: result.retryable },
          'Billing cycle failed'
        );
      } else if (result.status === 'SKIPPED') {
        this.logger.debug({ cycleId, attemptId: result.attemptId }, 'Billing cycle skipped (already processed)');
      }

      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error({ cycleId, error: errorMessage }, 'Error processing billing cycle');
      return {
        cycleId,
        attemptId: '',
        status: 'FAILED',
        errorMessage,
        retryable: false,
      };
    }
  }

  /**
   * Run a one-shot billing cycle (used by CLI commands).
   */
  async runOnce(): Promise<{ processed: number; failed: number; skipped: number }> {
    const startTime = Date.now();
    let processed = 0;
    let failed = 0;
    let skipped = 0;

    const graceCount = await this.billingService.processGracePeriods();

    const dueCycleIds = await this.billingService.findDueCycles();
    for (const cycleId of dueCycleIds) {
      const result = await this.processCycle(cycleId);
      if (result.status === 'SETTLED' || result.status === 'SUBMITTED') processed++;
      else if (result.status === 'SKIPPED') skipped++;
      else failed++;
    }

    const retryableCycleIds = await this.billingService.findRetryableCycles();
    for (const cycleId of retryableCycleIds) {
      const result = await this.processCycle(cycleId);
      if (result.status === 'SETTLED' || result.status === 'SUBMITTED') processed++;
      else if (result.status === 'SKIPPED') skipped++;
      else failed++;
    }

    const failedCount = await this.billingService.processFailedSubscriptions();

    this.logger.info(
      { processed, failed, skipped, graceCount, failedCount, durationMs: Date.now() - startTime },
      'One-shot billing cycle complete'
    );

    return { processed, failed, skipped };
  }

  /**
   * Check for low balance subscriptions and emit alerts.
   */
  async checkLowBalances(): Promise<number> {
    const lowBalance = await this.billingService.findLowBalanceSubscriptions();
    for (const item of lowBalance) {
      this.logger.warn(
        { agreementId: item.agreementId, balanceSpl: item.balanceSpl, requiredSpl: item.requiredSpl },
        'Low balance detected'
      );
    }
    return lowBalance.length;
  }
}
