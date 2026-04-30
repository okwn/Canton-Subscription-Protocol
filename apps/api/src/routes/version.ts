import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { APP_NAME, APP_VERSION } from '@canton/shared';

export async function versionRoutes(app: FastifyInstance) {
  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    return reply.send({
      name: APP_NAME,
      version: APP_VERSION,
      environment: process.env['NODE_ENV'] || 'development',
      timestamp: new Date().toISOString(),
    });
  });
}
