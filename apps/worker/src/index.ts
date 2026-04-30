import http from 'http';
import pino from 'pino';
import { APP_NAME, APP_VERSION } from '@canton/shared';
import { BillingScheduler } from './services/scheduler';
import type { RunMode } from './services/billing';

/** Generate a unique worker correlation ID */
function generateWorkerId() {
  return `wrk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const rootLogger = pino({
  level: process.env['NODE_ENV'] === 'production' ? 'info' : 'debug',
  transport:
    process.env['NODE_ENV'] !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  base: { service: APP_NAME, version: APP_VERSION },
});

const WORKER_ID = generateWorkerId();
rootLogger.info({ workerId: WORKER_ID }, 'Worker starting');

const WORKER_PORT = parseInt(process.env['WORKER_PORT'] || '3002', 10);
const BILLING_INTERVAL_MS =
  parseInt(process.env['BILLING_INTERVAL_MS'] || '60000', 10) || 60000;

type CliCommand = 'process due now' | 'retry failed now' | 'recalc deposits now';

function printUsage(): void {
  console.log(`
${APP_NAME} Worker v${APP_VERSION}

Usage:
  pnpm dev [command]           Run worker with optional CLI command
  pnpm dev process due now     Process all due billing cycles once
  pnpm dev retry failed now    Process all retryable failed cycles once
  pnpm dev recalc deposits now Check low-balance subscriptions and emit alerts

Environment variables:
  NODE_ENV             production|development (default: development)
  WORKER_PORT          HTTP health server port (default: 3002)
  BILLING_INTERVAL_MS  Billing cycle interval in ms (default: 60000)
  BILLING_MODE         dry-run|live-run (default: dry-run)
`);
}

async function runCliCommand(
  command: CliCommand,
  scheduler: BillingScheduler
): Promise<void> {
  rootLogger.info({ command }, 'Running CLI command');

  switch (command) {
    case 'process due now': {
      // Process grace periods + due cycles + retryable + failed transitions
      const result = await scheduler.runOnce();
      rootLogger.info(result, 'CLI command complete');
      break;
    }
    case 'retry failed now': {
      // Only process retryable cycles
      const { BillingService } = await import('./services/billing');
      const billingService = new BillingService(rootLogger, 'live-run');
      const cycleIds = await billingService.findRetryableCycles();
      let processed = 0;
      let failed = 0;
      for (const cycleId of cycleIds) {
        const result = await billingService.processCycle(cycleId);
        if (result.status === 'SETTLED' || result.status === 'SUBMITTED') processed++;
        else failed++;
      }
      rootLogger.info({ cycleIds: cycleIds.length, processed, failed }, 'Retry command complete');
      break;
    }
    case 'recalc deposits now': {
      const count = await scheduler.checkLowBalances();
      rootLogger.info({ lowBalanceCount: count }, 'Recalc command complete');
      break;
    }
  }
}

let scheduler: BillingScheduler | null = null;
let isShuttingDown = false;

const healthServer = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${WORKER_PORT}`);

  res.setHeader('Content-Type', 'application/json');

  if (url.pathname === '/health') {
    res.statusCode = 200;
    res.end(
      JSON.stringify({
        status: 'ok',
        service: APP_NAME,
        version: APP_VERSION,
        workerId: WORKER_ID,
        timestamp: new Date().toISOString(),
        scheduler: {
          running: scheduler?.isRunning() ?? false,
          lastCycle: scheduler?.getLastCycleTime() ?? null,
        },
      })
    );
    return;
  }

  if (url.pathname === '/ready') {
    // Worker is always ready (no external ledger connection required in this version)
    res.statusCode = 200;
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (url.pathname === '/mode') {
    // GET: return current mode
    if (req.method === 'GET') {
      res.statusCode = 200;
      res.end(JSON.stringify({ mode: scheduler ? 'running' : 'stopped' }));
      return;
    }
    // PUT: switch mode
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        try {
          const { mode } = JSON.parse(body) as { mode: RunMode };
          if (mode !== 'dry-run' && mode !== 'live-run') {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'mode must be dry-run or live-run' }));
            return;
          }
          scheduler?.setMode(mode);
          res.statusCode = 200;
          res.end(JSON.stringify({ mode }));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Invalid JSON body' }));
        }
      });
      return;
    }
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
});

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cliCommand = args[0] as CliCommand | undefined;
  const billingMode = (process.env['BILLING_MODE'] || 'dry-run') as RunMode;

  if (cliCommand && !['process due now', 'retry failed now', 'recalc deposits now'].includes(cliCommand)) {
    printUsage();
    process.exit(1);
  }

  rootLogger.info('='.repeat(60));
  rootLogger.info(`${APP_NAME} Worker v${APP_VERSION}`);
  rootLogger.info({ billingMode, billingIntervalMs: BILLING_INTERVAL_MS }, 'Initializing worker...');
  rootLogger.info('='.repeat(60));

  // Initialize scheduler
  scheduler = new BillingScheduler(rootLogger, billingMode, {
    intervalMs: BILLING_INTERVAL_MS,
  });

  scheduler.on('billing:cycle:start', (data) => {
    rootLogger.info({ cycleId: data.cycleId }, 'Billing cycle started');
  });

  scheduler.on('billing:cycle:complete', (data) => {
    rootLogger.info(
      { cycleId: data.cycleId, processed: data.processed, failed: data.failed, skipped: data.skipped },
      'Billing cycle completed'
    );
  });

  scheduler.on('billing:attempt', (data) => {
    rootLogger.debug(
      { cycleId: data.cycleId, attemptId: data.attemptId, status: data.status },
      'Billing attempt event'
    );
  });

  // CLI mode: run command and exit
  if (cliCommand) {
    rootLogger.info({ command: cliCommand }, 'Running in CLI mode');
    await runCliCommand(cliCommand, scheduler);
    scheduler = null;
    return;
  }

  // Daemon mode: start health server and scheduler
  healthServer.listen(WORKER_PORT, () => {
    rootLogger.info(`Health server listening on http://localhost:${WORKER_PORT}`);
  });

  scheduler.start();
  rootLogger.info('Billing scheduler started');

  // Graceful shutdown
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  for (const signal of signals) {
    process.on(signal, async () => {
      if (isShuttingDown) return;
      isShuttingDown = true;

      rootLogger.info(`Received ${signal}, initiating graceful shutdown...`);

      if (scheduler) {
        rootLogger.info('Stopping billing scheduler...');
        scheduler.stop();
      }

      healthServer.close();

      rootLogger.info('Worker shutdown complete');
      process.exit(0);
    });
  }

  rootLogger.info('='.repeat(60));
  rootLogger.info('Worker boot complete — all systems operational');
  rootLogger.info('='.repeat(60));
}

main().catch((err) => {
  rootLogger.error({ err }, 'Worker failed to start');
  process.exit(1);
});
