/**
 * Explorer Routes — Read-only proxy to ledger explorer
 *
 * All endpoints are read-only. No ledger state is modified.
 * Gracefully degrades: returns null/empty arrays when explorer is unavailable.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  queryContracts,
  getContractById,
  getTransaction,
  queryLedgerEvents,
  getSyncStatus,
} from '@canton/ledger';
import type { ExplorerQuery } from '@canton/ledger';

export async function explorerRoutes(app: FastifyInstance) {
  // GET /api/explorer/contracts — query contracts by template/party
  app.get('/contracts', async (req: FastifyRequest<{ Querystring: ExplorerQuery }>, reply) => {
    const query = req.query as ExplorerQuery;
    const contracts = await queryContracts({
      template: query.template,
      partyId: query.partyId,
      contractId: query.contractId,
      limit: query.limit ?? 100,
    });

    return reply.send({
      success: true,
      data: {
        contracts,
        source: 'explorer',
        count: contracts.length,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/explorer/contracts/:contractId — fetch single contract
  app.get('/contracts/:contractId', async (req: FastifyRequest<{ Params: { contractId: string } }>, reply) => {
    const { contractId } = req.params;
    const contract = await getContractById(contractId);

    if (!contract) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Contract not found on ledger' },
        timestamp: new Date().toISOString(),
      });
    }

    return reply.send({
      success: true,
      data: {
        contract,
        source: 'explorer',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/explorer/tx/:txHash — fetch transaction details
  app.get('/tx/:txHash', async (req: FastifyRequest<{ Params: { txHash: string } }>, reply) => {
    const { txHash } = req.params;
    const tx = await getTransaction(txHash);

    if (!tx) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Transaction not found on ledger' },
        timestamp: new Date().toISOString(),
      });
    }

    return reply.send({
      success: true,
      data: {
        transaction: tx,
        source: 'explorer',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/explorer/events/:partyId — fetch recent events for a party
  app.get('/events/:partyId', async (req: FastifyRequest<{ Params: { partyId: string }; Querystring: { limit?: string } }>, reply) => {
    const { partyId } = req.params;
    const limit = Math.min(parseInt(req.query.limit ?? '50', 10), 200);
    const events = await queryLedgerEvents(partyId, limit);

    return reply.send({
      success: true,
      data: {
        events,
        source: 'explorer',
        count: events.length,
        partyId,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/explorer/sync-status — check explorer health and sync lag
  app.get('/sync-status', async (req, reply) => {
    const status = await getSyncStatus();

    return reply.send({
      success: true,
      data: {
        ...status,
        source: 'explorer',
        degraded: !status.healthy,
      },
      timestamp: new Date().toISOString(),
    });
  });
}
