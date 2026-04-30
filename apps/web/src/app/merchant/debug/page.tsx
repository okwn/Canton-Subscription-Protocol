'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getMerchantSyncDebug, getMerchantReconcile, getMerchantRecentEvents } from '@/lib/api';

function SyncHealthBadge({ healthy, degraded }: { healthy: boolean; degraded: boolean }) {
  if (degraded || !healthy) return <Badge variant="warning">⚠ Degraded</Badge>;
  return <Badge variant="success">✓ Healthy</Badge>;
}

function formatLag(ms: number | null) {
  if (ms === null) return 'unknown';
  if (ms < 5000) return `${ms}ms`;
  return `${Math.round(ms / 1000)}s`;
}

export default function DebugPage() {
  const { data: syncData, isLoading: syncLoading } = useQuery({
    queryKey: ['merchant-debug-sync'],
    queryFn: getMerchantSyncDebug,
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const { data: reconcileData, isLoading: reconcileLoading } = useQuery({
    queryKey: ['merchant-debug-reconcile'],
    queryFn: getMerchantReconcile,
    staleTime: 15000,
  });

  const { data: eventsData, isLoading: eventsLoading } = useQuery({
    queryKey: ['merchant-debug-events'],
    queryFn: getMerchantRecentEvents,
    staleTime: 15000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Debug & Diagnostics</h1>
        <p className="text-muted-foreground text-sm">
          Internal observability — explorer sync status, reconciliation, and event timeline
        </p>
      </div>

      {/* Sync Health Overview */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Explorer Sync</CardTitle>
            <CardDescription>Source: explorer (read-only)</CardDescription>
          </CardHeader>
          <CardContent>
            {syncLoading ? (
              <div className="h-16 bg-slate-100 rounded animate-pulse" />
            ) : syncData ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <SyncHealthBadge
                    healthy={syncData.explorer.healthy}
                    degraded={syncData.explorer.degraded}
                  />
                  <span className="text-xs text-muted-foreground">{syncData.explorer.network}</span>
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Ledger ID</span>
                    <span className="font-mono">{syncData.explorer.ledgerId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Last indexed</span>
                    <span className="font-mono">
                      {syncData.explorer.lastIndexedAt
                        ? new Date(syncData.explorer.lastIndexedAt).toLocaleTimeString()
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sync lag</span>
                    <span className="font-mono">{formatLag(syncData.explorer.lagMs)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-red-500">Explorer unavailable — graceful degradation</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Billing Summary</CardTitle>
            <CardDescription>Source: local_db</CardDescription>
          </CardHeader>
          <CardContent>
            {syncLoading ? (
              <div className="h-16 bg-slate-100 rounded animate-pulse" />
            ) : syncData ? (
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total attempts</span>
                  <span className="font-medium">{syncData.billing.totalAttempts}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Settled</span>
                  <span className="font-medium text-green-600">
                    {syncData.billing.byStatus.settled}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Failed</span>
                  <span className="font-medium text-red-600">
                    {syncData.billing.byStatus.failed}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pending confirmation</span>
                  <span className="font-medium text-yellow-600">
                    {syncData.billing.byStatus.submitted + syncData.billing.byStatus.pending}
                  </span>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Reconciliation</CardTitle>
            <CardDescription>Source: local_db + explorer</CardDescription>
          </CardHeader>
          <CardContent>
            {reconcileLoading ? (
              <div className="h-16 bg-slate-100 rounded animate-pulse" />
            ) : reconcileData ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {reconcileData.total === 0 ? (
                    <Badge variant="success">✓ Clean</Badge>
                  ) : (
                    <Badge variant="warning">⚠ {reconcileData.total} items</Badge>
                  )}
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pending confirmation</span>
                    <span className="font-medium">
                      {reconcileData.summary.pending_confirmation}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status mismatch</span>
                    <span className="font-medium">
                      {reconcileData.summary.status_mismatch}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Ledger only</span>
                    <span className="font-medium">
                      {reconcileData.summary.ledger_only}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Reconciliation Detail */}
      {reconcileData && reconcileData.total > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Reconciliation Items</CardTitle>
            <CardDescription>Source: local_db — items awaiting ledger confirmation</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {reconcileData.mismatches.slice(0, 20).map((item, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg border text-xs ${
                    item.source === 'local_only'
                      ? 'bg-yellow-50 border-yellow-200'
                      : item.source === 'ledger_only'
                      ? 'bg-blue-50 border-blue-200'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Badge
                      variant={
                        item.source === 'local_only'
                          ? 'warning'
                          : item.source === 'ledger_only'
                          ? 'default'
                          : 'error'
                      }
                    >
                      {item.source}
                    </Badge>
                    <span className="font-medium">{item.description}</span>
                  </div>
                  {item.local && (
                    <div className="grid grid-cols-3 gap-2 mt-1 text-muted-foreground">
                      {Object.entries(item.local).map(([k, v]) => (
                        <div key={k}>
                          <span className="font-medium">{k}:</span>{' '}
                          {String(v).slice(0, 40)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ledger Event Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Ledger Event Timeline</CardTitle>
          <CardDescription>Source: explorer (read-only) + local audit log</CardDescription>
        </CardHeader>
        <CardContent>
          {eventsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : eventsData ? (
            <div className="space-y-2">
              {/* Ledger events */}
              {eventsData.ledgerEvents.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">
                    Ledger Events (explorer)
                  </p>
                  <div className="space-y-1">
                    {eventsData.ledgerEvents.slice(0, 25).map((event, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 text-xs py-1 border-b border-slate-100 last:border-0"
                      >
                        <span className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0" />
                        <span className="font-mono text-muted-foreground w-36">
                          {new Date(event.createdAt).toLocaleTimeString()}
                        </span>
                        <span className="font-mono text-blue-600 text-xs truncate max-w-[200px]">
                          {event.contractId}
                        </span>
                        <span className="text-muted-foreground truncate flex-1">
                          {event.template}
                        </span>
                        {event.archivedAt && (
                          <Badge variant="outline" className="text-xs">
                            archived
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Local audit events */}
              {eventsData.localAudit.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">
                    Local Audit Log (local_db)
                  </p>
                  <div className="space-y-1">
                    {eventsData.localAudit.slice(0, 25).map((audit, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 text-xs py-1 border-b border-slate-100 last:border-0"
                      >
                        <span className="w-2 h-2 rounded-full bg-slate-400 flex-shrink-0" />
                        <span className="font-mono text-muted-foreground w-36">
                          {new Date(audit.createdAt).toLocaleTimeString()}
                        </span>
                        <Badge variant="outline" className="text-xs">
                          {audit.action}
                        </Badge>
                        <span className="text-muted-foreground truncate flex-1">
                          {audit.entityType}
                          {audit.entityId ? ` — ${audit.entityId.slice(0, 12)}…` : ''}
                        </span>
                        {audit.requestId && (
                          <span className="font-mono text-muted-foreground text-xs">
                            req:{audit.requestId.slice(0, 8)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {eventsData.ledgerEvents.length === 0 &&
                eventsData.localAudit.length === 0 && (
                  <p className="text-xs text-muted-foreground">No events found.</p>
                )}
            </div>
          ) : (
            <p className="text-xs text-red-500">Failed to load events — explorer may be unavailable.</p>
          )}
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-600">
        <p className="font-medium mb-2">Data Source Legend</p>
        <div className="grid md:grid-cols-2 gap-2">
          <div>
            <strong className="font-medium">explorer (read-only)</strong> — queried from Lighthouse
            ledger explorer API. No credentials required. Gracefully degrades to empty data when
            unavailable.
          </div>
          <div>
            <strong className="font-medium">local_db</strong> — from the application PostgreSQL
            database. Contains billing attempts, subscriber records, and audit logs.
          </div>
          <div>
            <strong className="font-medium">pendingLedgerSync</strong> — local record exists with
            status SUBMITTED/PENDING but ledger confirmation not yet received.
          </div>
          <div>
            <strong className="font-medium">explorerVerified</strong> — local SETTLED record with
            a ledger tx hash present, indicating ledger confirmation received.
          </div>
        </div>
      </div>
    </div>
  );
}
