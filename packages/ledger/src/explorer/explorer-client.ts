/**
 * Explorer Client — Read-only ledger queries via Lighthouse API
 *
 * All functions are read-only. No ledger state is modified.
 * Gracefully degrades when the explorer API is unavailable.
 */

import { getLedgerConfig } from '../config/config';
import type { CantonContract, CantonTransaction, CantonEvent } from '../config/ledger-types';

export interface ExplorerQuery {
  template?: string;
  partyId?: string;
  contractId?: string;
  limit?: number;
}

// ============================================
// SYNC STATUS
// ============================================

export interface SyncStatus {
  network: string;
  ledgerId: string;
  lastIndexedAt: string | null;
  lagMs: number | null;
  healthy: boolean;
}

// ============================================
// DATA TRANSFER OBJECTS (raw explorer API responses)
// ============================================

export interface ExplorerContract {
  /** Full contract ID */
  id: string;
  /** Template name string e.g. "UtilityCommercial:CommercialAgreement" */
  template: string;
  /** Package ID */
  packageId?: string;
  signatories: string[];
  observers: string[];
  createdAt?: string;
  archivedAt?: string;
  createTransaction?: { transactionId: string; effectiveAt: string };
  archiveTransaction?: { transactionId: string; effectiveAt: string };
}

export interface ExplorerTransaction {
  commandId: string;
  transactionId: string;
  effectiveAt: string;
  events: ExplorerEvent[];
}

export interface ExplorerEvent {
  eventType: 'created' | 'archived' | 'exercised';
  contractId: string;
  template: string;
  parties: string[];
  choice?: string;
  arguments?: Record<string, unknown>;
  transactionId: string;
}

// ============================================
// ERROR / DEGRADATION
// ============================================

export class ExplorerUnavailableError extends Error {
  constructor(public readonly cause: unknown) {
    super('Ledger explorer is unavailable');
    this.name = 'ExplorerUnavailableError';
  }
}

// ============================================
// CONTRACT QUERIES
// ============================================

/**
 * Query active contracts from the ledger explorer.
 * Returns empty array if explorer is unreachable (graceful degradation).
 */
export async function queryContracts(query: ExplorerQuery): Promise<CantonContract[]> {
  const config = getLedgerConfig();
  const params = new URLSearchParams();
  if (query.template) params.set('template', query.template);
  if (query.partyId) params.set('party', query.partyId);
  if (query.contractId) params.set('contract_id', query.contractId);
  if (query.limit) params.set('limit', String(query.limit));

  try {
    const url = `${config.lighthouseExplorerUrl}/api/v1/contracts?${params}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new ExplorerUnavailableError(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;

    if (!Array.isArray(data)) return [];
    return normalizeContracts(data as ExplorerContract[]);
  } catch {
    return [];
  }
}

/**
 * Fetch a single contract by its Canton contract ID.
 */
export async function getContractById(contractId: string): Promise<CantonContract | null> {
  const config = getLedgerConfig();
  try {
    const url = `${config.lighthouseExplorerUrl}/api/v1/contracts/${encodeURIComponent(contractId)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as ExplorerContract;
    const contracts = normalizeContracts([data]);
    return contracts[0] ?? null;
  } catch {
    return null;
  }
}

// ============================================
// TRANSACTION QUERIES
// ============================================

/**
 * Fetch a single transaction by its Canton tx hash.
 */
export async function getTransaction(txHash: string): Promise<CantonTransaction | null> {
  const config = getLedgerConfig();
  try {
    const url = `${config.lighthouseExplorerUrl}/api/v1/transactions/${encodeURIComponent(txHash)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as ExplorerTransaction;
    return normalizeTransaction(data);
  } catch {
    return null;
  }
}

/**
 * Fetch recent ledger events for a given party.
 */
export async function queryLedgerEvents(partyId: string, limit = 50): Promise<CantonEvent[]> {
  const config = getLedgerConfig();
  try {
    const url = `${config.lighthouseExplorerUrl}/api/v1/events?party=${encodeURIComponent(partyId)}&limit=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new ExplorerUnavailableError(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return [];
    return normalizeEvents(data as ExplorerEvent[]);
  } catch {
    return [];
  }
}

// ============================================
// SYNC STATUS
// ============================================

/**
 * Check explorer sync status by pinging its health endpoint.
 */
export async function getSyncStatus(): Promise<SyncStatus> {
  const config = getLedgerConfig();
  try {
    const url = `${config.lighthouseExplorerUrl}/api/v1/health`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new ExplorerUnavailableError(`HTTP ${res.status}`);
    const data = (await res.json()) as { last_indexed_at?: string; ledger_id?: string };

    const lastIndexedAt = data?.last_indexed_at ?? null;
    const lagMs = lastIndexedAt
      ? Date.now() - new Date(lastIndexedAt).getTime()
      : null;

    return {
      network: config.network,
      ledgerId: data?.ledger_id ?? config.ledgerId,
      lastIndexedAt,
      lagMs,
      healthy: lagMs !== null && lagMs < 60_000,
    };
  } catch {
    return {
      network: config.network,
      ledgerId: config.ledgerId,
      lastIndexedAt: null,
      lagMs: null,
      healthy: false,
    };
  }
}

// ============================================
// COMMERCIAL AGREEMENT QUERIES
// ============================================

/**
 * Query active CommercialAgreement contracts for a given operator.
 */
export async function queryActiveAgreements(operator: string): Promise<CantonContract[]> {
  return queryContracts({ template: 'UtilityCommercial:CommercialAgreement', partyId: operator });
}

/**
 * Query pending CommercialAgreementInvoice contracts for a subscriber.
 */
export async function queryPendingInvoices(subscriber: string): Promise<CantonContract[]> {
  return queryContracts({ template: 'UtilityCommercial:CommercialAgreementInvoice', partyId: subscriber });
}

// ============================================
// NORMALIZERS (Explorer → Canton types)
// ============================================

function normalizeContracts(contracts: ExplorerContract[]): CantonContract[] {
  return contracts.map((c) => ({
    id: { value: c.id },
    template: { packageId: c.packageId ?? '', templateName: c.template },
    signatories: c.signatories ?? [],
    observers: c.observers ?? [],
    createdAt: c.createdAt ?? c.createTransaction?.effectiveAt ?? '',
    archivedAt: c.archivedAt ?? c.archiveTransaction?.effectiveAt,
  }));
}

function normalizeTransaction(tx: ExplorerTransaction): CantonTransaction {
  return {
    commandId: tx.commandId,
    transactionId: tx.transactionId,
    effectiveAt: tx.effectiveAt,
    events: normalizeEvents(tx.events ?? []),
  };
}

function normalizeEvents(events: ExplorerEvent[]): CantonEvent[] {
  return events.map((e) => ({
    eventType: e.eventType,
    contractId: e.contractId,
    template: { packageId: '', templateName: e.template },
    party: e.parties?.[0] ?? '',
    choice: e.choice,
    arguments: e.arguments,
  }));
}
