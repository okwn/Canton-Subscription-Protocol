export interface CantonConfig {
  grpcAddress: string;
  ledgerId: string;
  participantId?: string;
}

export interface CantonContract {
  id: string;
  template: string;
  key?: string;
  signatories: string[];
  observers: string[];
  createdAt: string;
  archivedAt?: string;
}

export interface CantonTransaction {
  txId: string;
  commandId: string;
  effectiveAt: string;
  events: CantonEvent[];
}

export interface CantonEvent {
  eventType: 'created' | 'archived' | 'exercise';
  contractId: string;
  template: string;
  party: string;
  choices?: string[];
  arguments?: Record<string, unknown>;
}

export class CantonClient {
  private config: CantonConfig;
  private partyId: string;

  constructor(config: CantonConfig, partyId: string) {
    this.config = config;
    this.partyId = partyId;
  }

  async connect(): Promise<void> {
    // gRPC connection will be established here via go-wallet-daml
    throw new Error('Not implemented - requires go-wallet-daml integration');
  }

  async disconnect(): Promise<void> {
    throw new Error('Not implemented');
  }

  async getActiveContracts(template: string): Promise<CantonContract[]> {
    throw new Error('Not implemented');
  }

  async submitCommand(
    template: string,
    choice: string,
    contractId: string,
    arguments_: Record<string, unknown>
  ): Promise<CantonTransaction> {
    throw new Error('Not implemented');
  }

  async subscribe(
    template: string,
    callback: (event: CantonEvent) => void
  ): Promise<() => void> {
    throw new Error('Not implemented');
  }

  getPartyId(): string {
    return this.partyId;
  }

  isConnected(): boolean {
    return false;
  }
}

export function createCantonClient(config: CantonConfig, partyId: string): CantonClient {
  return new CantonClient(config, partyId);
}
