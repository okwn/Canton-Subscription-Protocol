'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { Button } from '@canton/ui/button';
import { getBillingCycleDetail } from '@/lib/api';

const EXPLORER_BASE = process.env['NEXT_PUBLIC_EXPLORER_URL'] ?? 'https://lighthouse.cantonloop.com';

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, 'success' | 'warning' | 'error' | 'default' | 'outline'> = {
    SETTLED: 'success',
    SUBMITTED: 'warning',
    PENDING: 'warning',
    INSUFFICIENT_BALANCE: 'warning',
    FAILED: 'error',
  };
  return <Badge variant={variants[status] ?? 'default'}>{status}</Badge>;
}

function SyncBadge({ pending, verified }: { pending: boolean; verified: boolean }) {
  if (verified) return <Badge variant="success">✓ Verified on ledger</Badge>;
  if (pending) return <Badge variant="warning">⏳ Pending local sync</Badge>;
  return null;
}

function TxLink({ txHash, label }: { txHash: string | null; label?: string }) {
  if (!txHash) return <span className="text-muted-foreground text-sm">—</span>;
  const url = `${EXPLORER_BASE}/tx/${txHash}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-600 hover:underline font-mono text-xs"
    >
      {label ?? txHash.slice(0, 16)}…
      <sup className="ml-0.5">↗</sup>
    </a>
  );
}

function ContractLink({ contractId, label }: { contractId: string | null; label: string }) {
  if (!contractId) return <span className="text-muted-foreground text-sm">—</span>;
  const url = `${EXPLORER_BASE}/contracts/${encodeURIComponent(contractId)}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-600 hover:underline font-mono text-xs"
    >
      {label ?? contractId.slice(0, 16)}…
      <sup className="ml-0.5">↗</sup>
    </a>
  );
}

export default function BillingCycleDetailPage() {
  const { cycleId } = useParams<{ cycleId: string }>();
  const router = useRouter();

  const { data, isLoading, error } = useQuery({
    queryKey: ['billing-cycle', cycleId],
    queryFn: () => getBillingCycleDetail(cycleId),
    staleTime: 15000,
  });

  // Explorer sync status for context
  const { data: syncStatus } = useQuery({
    queryKey: ['explorer-sync'],
    queryFn: () =>
      fetch(`${process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001'}/api/explorer/sync-status`)
        .then((r) => r.json())
        .then((j) => j.data)
        .catch(() => null),
    staleTime: 30000,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-slate-100 rounded animate-pulse" />
        <div className="h-64 bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  if (error || !data?.cycle) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Billing Cycle Not Found</h1>
        <p className="text-muted-foreground">The billing cycle {cycleId} could not be found.</p>
        <Button variant="ghost" onClick={() => router.push('/merchant/billing')}>
          ← Back to Billing
        </Button>
      </div>
    );
  }

  const { cycle, attempts } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => router.push('/merchant/billing')}>
            ← Billing
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Billing Cycle Detail</h1>
            <p className="text-muted-foreground text-sm font-mono">{cycle.id}</p>
          </div>
        </div>

        {/* Explorer sync indicator */}
        {syncStatus && (
          <div className="flex items-center gap-2 text-sm">
            {syncStatus.degraded ? (
              <Badge variant="warning">⚠ Explorer degraded</Badge>
            ) : (
              <Badge variant="success">✓ Explorer synced</Badge>
            )}
            {syncStatus.lagMs !== null && (
              <span className="text-xs text-muted-foreground">
                lag {Math.round(syncStatus.lagMs / 1000)}s
              </span>
            )}
          </div>
        )}
      </div>

      {/* Cycle Summary */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Cycle Info</CardTitle>
            <CardDescription>Source: local_db</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Period</p>
                <p className="font-medium">
                  {new Date(cycle.periodStart).toLocaleDateString()} –{' '}
                  {new Date(cycle.periodEnd).toLocaleDateString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Scheduled</p>
                <p className="font-medium">{new Date(cycle.scheduledAt).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Expected Amount</p>
                <p className="font-medium">{cycle.amountSpl} SPL</p>
              </div>
              <div>
                <p className="text-muted-foreground">Billed Amount</p>
                <p className="font-medium">
                  {cycle.billedAmountSpl !== null ? `${cycle.billedAmountSpl} SPL` : '—'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Status</p>
                <p className="font-medium">{cycle.isClosed ? 'Closed' : 'Open'}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Idempotency Key</p>
                <p className="font-mono text-xs">{cycle.idempotencyKey}</p>
              </div>
            </div>

            <div className="pt-2 border-t">
              <p className="text-muted-foreground text-sm mb-1">Subscriber</p>
              <p className="font-mono text-sm">{cycle.subscriber.partyId}</p>
              <p className="text-xs text-muted-foreground">{cycle.subscriber.email ?? 'no email'}</p>
            </div>

            <div>
              <p className="text-muted-foreground text-sm mb-1">Plan</p>
              <p className="font-medium">{cycle.plan.name}</p>
              <p className="text-xs text-muted-foreground">{cycle.plan.monthlyFeeSpl} SPL/month</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ledger References</CardTitle>
            <CardDescription>Source: local_db + explorer (read-only)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Links open the ledger explorer. Explorer is read-only — data originates from local_db.
            </p>
            {attempts.map((attempt) => {
              const verified = attempt._meta.explorerVerified;
              const pending = attempt._meta.pendingLedgerSync;
              return (
                <div key={attempt.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={attempt.status} />
                    <SyncBadge pending={pending} verified={verified} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pl-2 border-l-2 border-slate-200">
                    <div>
                      <p className="text-muted-foreground">Tx Hash</p>
                      <TxLink txHash={attempt.ledgerTxHash} />
                    </div>
                    <div>
                      <p className="text-muted-foreground">Invoice Contract</p>
                      <ContractLink
                        contractId={attempt.ledgerInvoiceContractId}
                        label="Invoice"
                      />
                    </div>
                    <div>
                      <p className="text-muted-foreground">Settlement Contract</p>
                      <ContractLink
                        contractId={attempt.ledgerSettlementContractId}
                        label="Settlement"
                      />
                    </div>
                    <div>
                      <p className="text-muted-foreground">Idempotency Key</p>
                      <p className="font-mono text-xs">{attempt.idempotencyKey}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Attempt Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Billing Attempts</CardTitle>
          <CardDescription>Source: local_db</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {attempts.map((attempt, i) => (
              <div key={attempt.id} className="flex gap-4">
                {/* Timeline dot */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-3 h-3 rounded-full mt-1 ${
                      attempt.status === 'SETTLED'
                        ? 'bg-green-500'
                        : attempt.status === 'FAILED'
                        ? 'bg-red-500'
                        : 'bg-yellow-500'
                    }`}
                  />
                  {i < attempts.length - 1 && <div className="w-0.5 flex-1 bg-slate-200 mt-1" />}
                </div>

                {/* Attempt details */}
                <div className="flex-1 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm">Attempt #{attempt.attemptNumber}</span>
                    <StatusBadge status={attempt.status} />
                    {attempt._meta.explorerVerified && (
                      <Badge variant="success">✓ Ledger confirmed</Badge>
                    )}
                    {attempt._meta.pendingLedgerSync && (
                      <Badge variant="warning">⏳ Awaiting sync</Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pl-2 border-l-0">
                    <div>
                      <p className="text-muted-foreground">Amount</p>
                      <p className="font-medium">{attempt.amountSpl} SPL</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Processed</p>
                      <p className="font-medium">
                        {attempt.processedAt
                          ? new Date(attempt.processedAt).toLocaleString()
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Created</p>
                      <p className="font-medium">
                        {new Date(attempt.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Tx Hash</p>
                      <TxLink txHash={attempt.ledgerTxHash} />
                    </div>
                  </div>

                  {attempt.errorMessage && (
                    <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                      <p className="font-medium">Error:</p>
                      <p>{attempt.errorMessage}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {attempts.length === 0 && (
              <p className="text-muted-foreground text-sm">No attempts recorded.</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Explorer Verification Note */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-600">
        <p className="font-medium mb-1">Data Sources</p>
        <ul className="space-y-1">
          <li>• <strong>local_db</strong>: Billing attempts, cycle metadata, subscriber info, idempotency keys</li>
          <li>• <strong>explorer (read-only)</strong>: Transaction hashes, contract IDs, event timestamps</li>
          <li>• <strong>explorerVerified</strong>: Set when attempt status is SETTLED and ledger tx hash is present</li>
          <li>• <strong>pendingLedgerSync</strong>: Set when attempt is SUBMITTED/PENDING but ledger confirmation is pending</li>
        </ul>
      </div>
    </div>
  );
}
