/**
 * Canton Subscription Protocol — Ledger Error Taxonomy
 *
 * Error hierarchy:
 * - LedgerError (base)
 *   ├── WalletError (user rejected, not connected, etc.)
 *   ├── PaymentError (insufficient funds, payment required)
 *   ├── LedgerTimeoutError (submission timeout, no response)
 *   ├── DuplicateCommandError (idempotency violation)
 *   ├── UnsupportedError (unknown template/package)
 *   ├── ValidationError (pre-flight check failed)
 *   └── DisclosureError (missing explicit disclosure)
 */

export class LedgerError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: unknown,
    public readonly retryable: boolean = false
  ) {
    super(message);
    this.name = 'LedgerError';
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details,
      retryable: this.retryable,
    };
  }
}

// ============================================
// WALLET ERRORS
// ============================================

export class WalletNotConnectedError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Wallet is not connected. Please connect your Loop Wallet.',
      'WALLET_NOT_CONNECTED',
      details,
      false
    );
    this.name = 'WalletNotConnectedError';
  }
}

export class WalletConnectionRejectedError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Wallet connection was rejected by user.',
      'WALLET_CONNECTION_REJECTED',
      details,
      false
    );
    this.name = 'WalletConnectionRejectedError';
  }
}

export class WalletDisconnectedError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Wallet was disconnected unexpectedly.',
      'WALLET_DISCONNECTED',
      details,
      true
    );
    this.name = 'WalletDisconnectedError';
  }
}

export class WalletSigningError extends LedgerError {
  constructor(
    message: string,
    details?: unknown,
    retryable: boolean = false
  ) {
    super(message, 'WALLET_SIGNING_ERROR', details, retryable);
    this.name = 'WalletSigningError';
  }
}

export class SessionExpiredError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Wallet session has expired. Please reconnect.',
      'SESSION_EXPIRED',
      details,
      false
    );
    this.name = 'SessionExpiredError';
  }
}

// ============================================
// PAYMENT ERRORS
// ============================================

export class InsufficientHoldingsError extends LedgerError {
  constructor(
    public readonly required: string,
    public readonly available: string,
    public readonly asset: string = 'SPL',
    details?: unknown
  ) {
    super(
      `Insufficient holdings: required ${required} ${asset}, available ${available} ${asset}`,
      'INSUFFICIENT_HOLDINGS',
      { required, available, asset, ...(details as object) },
      false
    );
    this.name = 'InsufficientHoldingsError';
  }
}

export class PaymentRequiredError extends LedgerError {
  constructor(
    message: string = 'Payment is required to proceed.',
    details?: unknown
  ) {
    super(message, 'PAYMENT_REQUIRED', details, false);
    this.name = 'PaymentRequiredError';
  }
}

export class TopupRejectedError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Topup was rejected by the ledger or wallet.',
      'TOPUP_REJECTED',
      details,
      false
    );
    this.name = 'TopupRejectedError';
  }
}

// ============================================
// LEDGER TIMEOUT / NETWORK ERRORS
// ============================================

export class LedgerTimeoutError extends LedgerError {
  constructor(
    public readonly commandId: string,
    public readonly template?: string,
    details?: unknown
  ) {
    super(
      `Ledger submission timed out for command ${commandId}${template ? ` (${template})` : ''}.`,
      'LEDGER_TIMEOUT',
      { commandId, template, ...(details as object) },
      true
    );
    this.name = 'LedgerTimeoutError';
  }
}

export class LedgerSubmissionError extends LedgerError {
  constructor(
    message: string,
    public readonly commandId?: string,
    public readonly txHash?: string,
    details?: unknown
  ) {
    super(
      message,
      'LEDGER_SUBMISSION_ERROR',
      { commandId, txHash, ...(details as object) },
      true
    );
    this.name = 'LedgerSubmissionError';
  }
}

export class LedgercommittedError extends LedgerError {
  constructor(
    public readonly txHash: string,
    public readonly reason?: string,
    details?: unknown
  ) {
    super(
      `Transaction ${txHash} failed to commit: ${reason ?? 'Unknown reason'}.`,
      'LEDGER_COMMIT_FAILED',
      { txHash, reason, ...(details as object) },
      false
    );
    this.name = 'LedgerCommittedError';
  }
}

// ============================================
// DUPLICATE / IDEMPOTENCY ERRORS
// ============================================

export class DuplicateCommandError extends LedgerError {
  constructor(
    public readonly idempotencyKey: string,
    public readonly originalTxHash?: string,
    details?: unknown
  ) {
    super(
      `Command with idempotency key "${idempotencyKey}" was already submitted.`,
      'DUPLICATE_COMMAND',
      { idempotencyKey, originalTxHash, ...(details as object) },
      false
    );
    this.name = 'DuplicateCommandError';
  }
}

export class ContractAlreadyExistsError extends LedgerError {
  constructor(
    public readonly template: string,
    public readonly contractId?: string,
    details?: unknown
  ) {
    super(
      `Contract of type ${template} already exists.`,
      'CONTRACT_ALREADY_EXISTS',
      { template, contractId, ...(details as object) },
      false
    );
    this.name = 'ContractAlreadyExistsError';
  }
}

// ============================================
// VALIDATION / CONTRACT ERRORS
// ============================================

export class UnsupportedPackageError extends LedgerError {
  constructor(
    public readonly packageName: string,
    details?: unknown
  ) {
    super(
      `Package "${packageName}" is not supported by this integration.`,
      'UNSUPPORTED_PACKAGE',
      { packageName, ...(details as object) },
      false
    );
    this.name = 'UnsupportedPackageError';
  }
}

export class UnsupportedTemplateError extends LedgerError {
  constructor(
    public readonly template: string,
    public readonly packageName?: string,
    details?: unknown
  ) {
    super(
      `Template "${template}"${packageName ? ` in package "${packageName}"` : ''} is not supported.`,
      'UNSUPPORTED_TEMPLATE',
      { template, packageName, ...(details as object) },
      false
    );
    this.name = 'UnsupportedTemplateError';
  }
}

export class ContractNotFoundError extends LedgerError {
  constructor(
    public readonly template: string,
    public readonly contractId?: string,
    public readonly key?: string,
    details?: unknown
  ) {
    super(
      `Contract of type ${template} not found${contractId ? ` (${contractId})` : ''}.`,
      'CONTRACT_NOT_FOUND',
      { template, contractId, key, ...(details as object) },
      false
    );
    this.name = 'ContractNotFoundError';
  }
}

export class ValidationError extends LedgerError {
  constructor(
    message: string,
    public readonly field?: string,
    details?: unknown
  ) {
    super(message, 'VALIDATION_ERROR', { field, ...(details as object) }, false);
    this.name = 'ValidationError';
  }
}

export class PreFlightCheckFailedError extends LedgerError {
  constructor(
    message: string,
    public readonly checks: Record<string, boolean>,
    details?: unknown
  ) {
    super(
      `Pre-flight check failed: ${message}`,
      'PREFLIGHT_CHECK_FAILED',
      { checks, ...(details as object) },
      false
    );
    this.name = 'PreFlightCheckFailedError';
  }
}

// ============================================
// DISCLOSURE / AUTHORIZATION ERRORS
// ============================================

export class MissingExplicitDisclosureError extends LedgerError {
  constructor(
    public readonly template: string,
    public readonly party: string,
    public readonly requiredParties: string[],
    details?: unknown
  ) {
    super(
      `Party "${party}" must be an explicit disclosed party for ${template} contracts. Required: ${requiredParties.join(', ')}.`,
      'MISSING_EXPLICIT_DISCLOSURE',
      { template, party, requiredParties, ...(details as object) },
      false
    );
    this.name = 'MissingExplicitDisclosureError';
  }
}

export class UnauthorizedPartyError extends LedgerError {
  constructor(
    public readonly party: string,
    public readonly action: string,
    details?: unknown
  ) {
    super(
      `Party "${party}" is not authorized to perform "${action}".`,
      'UNAUTHORIZED_PARTY',
      { party, action, ...(details as object) },
      false
    );
    this.name = 'UnauthorizedPartyError';
  }
}

export class InvalidLedgerTimeError extends LedgerError {
  constructor(details?: unknown) {
    super(
      'Ledger time is invalid or expired. Please retry.',
      'INVALID_LEDGER_TIME',
      details,
      true
    );
    this.name = 'InvalidLedgerTimeError';
  }
}

// ============================================
// UTILITY ERROR FACTORY
// ============================================

export function isLedgerError(err: unknown): err is LedgerError {
  return err instanceof LedgerError;
}

export function isRetryable(err: unknown): boolean {
  return err instanceof LedgerError && err.retryable === true;
}

export function getErrorCode(err: unknown): string {
  if (err instanceof LedgerError) return err.code;
  if (err instanceof Error) return err.message;
  return 'UNKNOWN_ERROR';
}
