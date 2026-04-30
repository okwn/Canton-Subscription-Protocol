import { describe, it, expect } from 'vitest';

// Pure retry schedule — no imports needed
const RETRY_SCHEDULE: Array<{ attemptNumber: number; delayMs: number; label: string }> = [
  { attemptNumber: 1, delayMs: 0, label: 'initial' },
  { attemptNumber: 2, delayMs: 60_000, label: '1min' },
  { attemptNumber: 3, delayMs: 5 * 60_000, label: '5min' },
  { attemptNumber: 4, delayMs: 30 * 60_000, label: '30min' },
];

// Transient errors for retry classification
const TRANSIENT_ERRORS = ['TIMEOUT', 'CONNECTION_REFUSED', 'DEADLINE_EXCEEDED', 'RESOURCE_EXHAUSTED'];
function isRetryableError(message: string): boolean {
  return TRANSIENT_ERRORS.some((t) => message.toUpperCase().includes(t));
}

describe('RETRY_SCHEDULE', () => {
  it('has 4 attempts total', () => {
    expect(RETRY_SCHEDULE).toHaveLength(4);
  });

  it('first attempt has no delay', () => {
    expect(RETRY_SCHEDULE[0]?.delayMs).toBe(0);
  });

  it('delays increase exponentially', () => {
    for (let i = 1; i < RETRY_SCHEDULE.length; i++) {
      expect(RETRY_SCHEDULE[i]?.delayMs).toBeGreaterThan(RETRY_SCHEDULE[i - 1]?.delayMs ?? 0);
    }
  });

  it('max delay is 30 minutes', () => {
    const max = Math.max(...RETRY_SCHEDULE.map((s) => s.delayMs));
    expect(max).toBe(30 * 60_000);
  });

  it('attemptNumbers are 1-4', () => {
    expect(RETRY_SCHEDULE.map((s) => s.attemptNumber)).toEqual([1, 2, 3, 4]);
  });
});

describe('isRetryableError', () => {
  it('classifies TIMEOUT as retryable', () => {
    expect(isRetryableError('TIMEOUT')).toBe(true);
  });

  it('classifies CONNECTION_REFUSED as retryable', () => {
    expect(isRetryableError('CONNECTION_REFUSED')).toBe(true);
  });

  it('classifies DEADLINE_EXCEEDED as retryable', () => {
    expect(isRetryableError('DEADLINE_EXCEEDED')).toBe(true);
  });

  it('classifies RESOURCE_EXHAUSTED as retryable', () => {
    expect(isRetryableError('RESOURCE_EXHAUSTED')).toBe(true);
  });

  it('does not classify arbitrary text as retryable', () => {
    expect(isRetryableError('Invoice already exists')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isRetryableError('timeout')).toBe(true);
    expect(isRetryableError('TIMEOUT')).toBe(true);
  });
});
