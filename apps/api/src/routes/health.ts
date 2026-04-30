import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { APP_NAME, APP_VERSION } from '@canton/shared';

const startTime = Date.now();

export async function healthRoutes(app: FastifyInstance) {
  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const uptime = Math.floor((Date.now() - startTime) / 1000);

    return reply.send({
      status: 'ok',
      service: APP_NAME,
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
      uptime,
    });
  });

  app.get('/live', async (req: FastifyRequest, reply: FastifyReply) => {
    return reply.send({ status: 'ok' });
  });

  app.get('/ready', async (req: FastifyRequest, reply: FastifyReply) => {
    // TODO: Add database and ledger connectivity checks
    return reply.send({
      status: 'ok',
      checks: {
        database: { status: 'ok' },
        ledger: { status: 'ok' },
      },
    });
  });
}
