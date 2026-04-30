import Fastify from 'fastify';
import cors from '@fastify/cors';
import { healthRoutes } from './routes/health';
import { versionRoutes } from './routes/version';
import { subscriptionRoutes } from './routes/subscription';
import { planRoutes as subscriptionPlanRoutes } from './routes/plans';
import { subscriberRoutes } from './routes/subscribers';
import { billingRoutes } from './routes/billing';
import { checkoutLinkRoutes } from './routes/checkout-links';
import { checkoutRoutes } from './routes/checkout/checkout';
import { checkoutStatusRoutes } from './routes/checkout/status';
import { merchantDashboardRoutes } from './routes/merchant';
import { explorerRoutes } from './routes/explorer';
import { debugRoutes } from './routes/debug';
import { APP_NAME, APP_VERSION } from '@canton/shared';

const PORT = parseInt(process.env['API_PORT'] || '3001', 10);
const HOST = process.env['HOST'] || '0.0.0.0';

/** Generate a short unique request ID */
function generateRequestId() {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

const app = Fastify({
  logger: {
    level: process.env['NODE_ENV'] === 'production' ? 'info' : 'debug',
    transport:
      process.env['NODE_ENV'] !== 'production'
        ? {
            target: 'pino-pretty',
            options: { colorize: true },
          }
        : undefined,
    // Add request ID to every log line automatically
    base: { service: APP_NAME, version: APP_VERSION },
  },
  // Fastify generates a unique request ID per request (used in log context)
  requestIdHeader: 'X-Request-ID',
  requestIdLogLabel: 'requestId',
  genReqId: generateRequestId,
});

/** Decorate every request with the request ID for use in route handlers */
app.addHook('onRequest', async (req, reply) => {
  // Expose request ID in reply headers for client correlation
  reply.header('X-Request-ID', req.id);
});

async function main() {
  // CORS
  await app.register(cors, {
    origin: process.env['FRONTEND_URL'] || 'http://localhost:3000',
    credentials: true,
  });

  // Routes
  await app.register(healthRoutes, { prefix: '/health' });
  await app.register(versionRoutes, { prefix: '/api/version' });
  await app.register(subscriptionRoutes, { prefix: '/api/subscriptions' });
  await app.register(subscriptionPlanRoutes, { prefix: '/api/plans' });
  await app.register(subscriberRoutes, { prefix: '/api/subscribers' });
  await app.register(billingRoutes, { prefix: '/api/billing' });
  await app.register(checkoutLinkRoutes, { prefix: '/api/checkout-links' });
  await app.register(checkoutRoutes, { prefix: '/api/checkout' });
  await app.register(checkoutStatusRoutes, { prefix: '/api/checkout' });
  await app.register(merchantDashboardRoutes, { prefix: '/api/merchant' });
  await app.register(explorerRoutes, { prefix: '/api/explorer' });
  await app.register(debugRoutes, { prefix: '/api/merchant/debug' });

  // Root redirect to health
  app.get('/', async () => ({ redirect: '/health' }));

  // Graceful shutdown
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  for (const signal of signals) {
    process.on(signal, async () => {
      app.log.info(`Received ${signal}, shutting down gracefully...`);
      await app.close();
      process.exit(0);
    });
  }

  await app.listen({ port: PORT, host: HOST });
  app.log.info(`Canton Subscription API running on http://${HOST}:${PORT}`);
  app.log.info(`Version: ${APP_VERSION}`);
}

main().catch((err) => {
  console.error('Failed to start API server:', err);
  process.exit(1);
});
