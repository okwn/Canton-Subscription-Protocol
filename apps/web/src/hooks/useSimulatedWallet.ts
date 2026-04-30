'use client';

import { useState, useCallback, useEffect } from 'react';

export interface WalletSession {
  sessionId: string;
  partyId: string;
  connected: boolean;
  connectedAt: string;
}

export interface WalletHolding {
  symbol: string;
  amount: number;
  contractId: string;
}

export interface WalletInfo {
  session: WalletSession;
  holdings: WalletHolding[];
  totalSPL: number;
}

// Simulates a Loop wallet connection for demo purposes
// In production, replace with actual Loop SDK integration
export function useSimulatedWallet() {
  const [session, setSession] = useState<WalletSession | null>(null);
  const [holdings, setHoldings] = useState<WalletHolding[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Try to restore session from sessionStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = sessionStorage.getItem('loop_wallet_session');
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as WalletSession;
        // Check if session is less than 10 minutes old
        if (Date.now() - new Date(parsed.connectedAt).getTime() < 10 * 60 * 1000) {
          setSession(parsed);
          // Simulate restored holdings
          setHoldings([
            { symbol: 'SPL', amount: 100, contractId: 'holding_sim_001' },
          ]);
        } else {
          sessionStorage.removeItem('loop_wallet_session');
        }
      } catch {
        sessionStorage.removeItem('loop_wallet_session');
      }
    }
  }, []);

  const connect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);

    try {
      // Simulate QR code connection delay
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Generate a simulated party ID
      const partyId = `party_${Math.random().toString(36).slice(2, 10)}`;
      const newSession: WalletSession = {
        sessionId: `session_${Date.now()}`,
        partyId,
        connected: true,
        connectedAt: new Date().toISOString(),
      };

      // Simulate initial holdings (demo: user has 100 SPL)
      const simulatedHoldings: WalletHolding[] = [
        { symbol: 'SPL', amount: 100, contractId: 'holding_sim_001' },
      ];

      setSession(newSession);
      setHoldings(simulatedHoldings);
      sessionStorage.setItem('loop_wallet_session', JSON.stringify(newSession));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setSession(null);
    setHoldings([]);
    sessionStorage.removeItem('loop_wallet_session');
  }, []);

  const getBalance = useCallback(async (): Promise<number> => {
    // Simulate balance check delay
    await new Promise((resolve) => setTimeout(resolve, 300));
    return holdings.find((h) => h.symbol === 'SPL')?.amount ?? 0;
  }, [holdings]);

  const hasEnoughBalance = useCallback(
    async (required: number): Promise<{ sufficient: boolean; available: number }> => {
      const available = await getBalance();
      return { sufficient: available >= required, available };
    },
    [getBalance]
  );

  const submitTransaction = useCallback(
    async (
      _template: string,
      _choice: string,
      _args: Record<string, unknown>
    ): Promise<{ txHash: string; status: 'submitted' | 'committed' }> => {
      setIsProcessing(true);
      setError(null);

      try {
        // Simulate ledger transaction delay
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // Simulate occasional failures for demo (10% chance)
        if (Math.random() < 0.1) {
          throw new Error('INSUFFICIENT_BALANCE: Not enough SPL tokens for this transaction');
        }

        const txHash = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        return { txHash, status: 'committed' };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Transaction failed';
        setError(message);
        // Map error codes to user-friendly messages
        if (message.includes('INSUFFICIENT_BALANCE')) {
          throw new Error('Insufficient balance. Please top up your wallet and try again.');
        }
        throw err;
      } finally {
        setIsProcessing(false);
      }
    },
    []
  );

  return {
    session,
    holdings,
    isConnecting,
    isProcessing,
    error,
    connect,
    disconnect,
    getBalance,
    hasEnoughBalance,
    submitTransaction,
    clearError: () => setError(null),
  };
}
