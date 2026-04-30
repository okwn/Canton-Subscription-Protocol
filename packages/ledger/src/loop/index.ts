export interface LoopConfig {
  baseUrl: string;
  apiKey?: string;
}

export interface LoopSession {
  sessionId: string;
  partyId: string;
  connected: boolean;
  createdAt: string;
}

export interface LoopTransaction {
  txId: string;
  status: 'pending' | 'signed' | 'submitted' | 'committed' | 'failed';
  template: string;
  choice: string;
  parties: string[];
  createdAt: string;
  committedAt?: string;
}

export interface LoopWalletInfo {
  partyId: string;
  displayName: string;
  balanceSPL: number;
  holdings: HoldingInfo[];
}

export interface HoldingInfo {
  contractId: string;
  template: string;
  amount: number;
  currency: string;
}

export class LoopClient {
  private config: LoopConfig;

  constructor(config: LoopConfig) {
    this.config = config;
  }

  async createSession(qrData?: string): Promise<LoopSession> {
    throw new Error('Not implemented - requires Loop SDK server-side integration');
  }

  async validateSession(sessionId: string): Promise<boolean> {
    throw new Error('Not implemented');
  }

  async getWalletInfo(partyId: string): Promise<LoopWalletInfo> {
    throw new Error('Not implemented');
  }

  async submitTransaction(
    sessionId: string,
    template: string,
    choice: string,
    arguments_: Record<string, unknown>
  ): Promise<LoopTransaction> {
    throw new Error('Not implemented');
  }

  async queryContracts(
    sessionId: string,
    template: string
  ): Promise<unknown[]> {
    throw new Error('Not implemented');
  }
}

export function createLoopClient(config: LoopConfig): LoopClient {
  return new LoopClient(config);
}
