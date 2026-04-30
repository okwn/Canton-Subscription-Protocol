/**
 * Loop Browser SDK Adapter
 *
 * Wraps Loop SDK for browser wallet connection.
 * Server-side signing uses the utility operator backend.
 */

import { getLedgerConfig } from '../config/config';
import {
  WalletNotConnectedError,
  WalletConnectionRejectedError,
  SessionExpiredError,
  InsufficientHoldingsError,
} from '../errors/ledger-errors';
import type { WalletInfo, Holding } from '../config/ledger-types';
import { mapHolding, splToNumber } from '../config/ledger-mappers';

// ============================================
// TYPES
// ============================================

export interface LoopSession {
  sessionId: string;
  partyId: string;
  connected: boolean;
  connectedAt: string;
}

export interface LoopConnectOptions {
  /** Connect to a specific party or create new */
  partyId?: string;
  /** QR code data from server */
  qrData?: string;
}

export interface SignMessageOptions {
  message: string;
  purpose?: string;
}

// ============================================
// IDEMPOTENCY
// ============================================

let _session: LoopSession | null = null;
let _holdingsCache: Holding[] | null = null;
let _holdingsCacheTime = 0;
const HOLDINGS_CACHE_TTL_MS = 5000;

export function generateCommandId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

// ============================================
// LOOP SESSION MANAGER
// ============================================

export async function initLoopSession(): Promise<LoopSession> {
  if (_session?.connected) {
    return _session;
  }

  // In real implementation, this uses Loop SDK's connect flow
  // For now, return a placeholder session
  const config = getLedgerConfig();

  _session = {
    sessionId: generateCommandId('session'),
    partyId: config.operatorPartyId,
    connected: false,
    connectedAt: new Date().toISOString(),
  };

  return _session;
}

export async function connectLoopWallet(_options?: LoopConnectOptions): Promise<LoopSession> {
  if (!_session) {
    await initLoopSession();
  }

  // Loop SDK connect flow:
  // 1. Server creates a session challenge
  // 2. Client displays QR code
  // 3. User scans with Loop Wallet
  // 4. Wallet signs challenge
  // 5. Server validates and creates session

  // Placeholder - real implementation:
  throw new WalletConnectionRejectedError('Loop SDK not initialized');
}

export async function reconnectLoopWallet(): Promise<LoopSession> {
  if (!_session) {
    return connectLoopWallet();
  }

  // Attempt to reconnect existing session
  _session.connected = false;
  return connectLoopWallet({ partyId: _session.partyId });
}

export async function disconnectLoopWallet(): Promise<void> {
  if (_session) {
    _session.connected = false;
    _session = null;
  }
  _holdingsCache = null;
}

export async function validateSession(): Promise<boolean> {
  if (!_session) return false;

  // In real implementation, call utility operator backend to validate session
  return _session.connected;
}

// ============================================
// HOLDINGS
// ============================================

export async function getHoldings(partyId?: string): Promise<Holding[]> {
  const targetParty = partyId ?? _session?.partyId;
  if (!targetParty) {
    throw new WalletNotConnectedError();
  }

  // Return cached if fresh
  if (_holdingsCache && Date.now() - _holdingsCacheTime < HOLDINGS_CACHE_TTL_MS) {
    return _holdingsCache;
  }

  // In real implementation:
  // 1. Call Loop SDK: provider.getHoldings()
  // 2. Map raw to Holding[]
  // 3. Cache result

  // Placeholder
  _holdingsCache = [];
  _holdingsCacheTime = Date.now();

  return _holdingsCache;
}

export async function getBalanceSPL(partyId?: string): Promise<bigint> {
  const holdings = await getHoldings(partyId);
  return holdings
    .filter((h) => h.asset.symbol === 'SPL')
    .reduce((sum, h) => sum + h.amount, 0n);
}

export async function requireBalanceSPL(
  required: bigint,
  partyId?: string
): Promise<{ sufficient: boolean; available: bigint }> {
  const available = await getBalanceSPL(partyId);
  return {
    sufficient: available >= required,
    available,
  };
}

// ============================================
// SIGNING
// ============================================

export async function signMessage(
  _options: SignMessageOptions
): Promise<{ signature: string; partyId: string }> {
  if (!_session?.connected) {
    throw new WalletNotConnectedError();
  }

  // In real implementation:
  // const result = await provider.signMessage(options.message, options.purpose);
  // return { signature: result.signature, partyId: _session.partyId };

  throw new Error('Loop SDK signing not implemented');
}

// ============================================
// TRANSACTION SUBMISSION
// ============================================

export async function submitTransaction(
  template: string,
  choice: string,
  arguments_: Record<string, unknown>,
  _options?: { commandId?: string }
): Promise<{ txHash: string; status: 'submitted' | 'committed' }> {
  if (!_session?.connected) {
    throw new WalletNotConnectedError();
  }

  const commandId = _options?.commandId ?? generateCommandId('cmd');

  // In real implementation:
  // 1. Build DAML command
  // 2. Submit via Loop SDK
  // 3. Wait for confirmation

  // Placeholder - real implementation would call Loop SDK
  return {
    txHash: `tx_${commandId}`,
    status: 'submitted',
  };
}

// ============================================
// LEDGER QUERY
// ============================================

export async function queryContracts(
  template: string,
  _partyFilter?: string[]
): Promise<unknown[]> {
  if (!_session?.connected) {
    throw new WalletNotConnectedError();
  }

  // In real implementation:
  // const contracts = await provider.queryContracts(template, partyFilter);
  // return contracts;

  return [];
}

// ============================================
// SESSION EXPORT
// ============================================

export function getCurrentSession(): LoopSession | null {
  return _session;
}

export function isConnected(): boolean {
  return _session?.connected ?? false;
}
