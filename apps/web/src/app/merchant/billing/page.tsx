'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getBillingEvents, type BillingListItem } from '@/lib/api';

export default function BillingPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['billing'],
    queryFn: () => getBillingEvents({ pageSize: 50 }),
    staleTime: 30000,
  });

  if (isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Billing</h1>
            <p className="text-muted-foreground">Monitor billing and settlements</p>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Pending Invoices</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent Settlements</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Billing</h1>
            <p className="text-muted-foreground">Monitor billing and settlements</p>
          </div>
        </div>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <p className="text-red-600">Failed to load billing data: {error.message}</p>
            <Button variant="secondary" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const events = data?.data ?? [];
  const pendingInvoices = events.filter((e: BillingListItem) => !e.isClosed);
  const settledCycles = events.filter((e: BillingListItem) => e.isClosed && e.attempts.some((a) => a.status === 'SETTLED'));
  const failedCycles = events.filter((e: BillingListItem) => e.isClosed && e.attempts.every((a) => a.status === 'FAILED' || a.status === 'INSUFFICIENT_BALANCE'));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Billing</h1>
          <p className="text-muted-foreground">Monitor billing and settlements</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pending Invoices
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{pendingInvoices.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Settled This Period
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">{settledCycles.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Failed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">{failedCycles.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Billing History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Billing History ({data?.pagination.total ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-muted-foreground border-2 border-dashed rounded-md">
              No billing events yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Period
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Subscriber
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Plan
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Amount
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Status
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Attempts
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event: BillingListItem) => {
                    const lastAttempt = event.attempts[0];
                    const status = lastAttempt?.status ?? (event.isClosed ? 'UNKNOWN' : 'PENDING');

                    return (
                      <tr key={event.id} className="border-b hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="text-sm">
                            <p>{new Date(event.periodStart).toLocaleDateString()}</p>
                            <p className="text-muted-foreground">
                              to {new Date(event.periodEnd).toLocaleDateString()}
                            </p>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium">{event.subscriber?.partyId ?? 'N/A'}</p>
                          <p className="text-sm text-muted-foreground">
                            {event.subscriber?.email ?? 'No email'}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium">{event.plan?.name ?? 'N/A'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold">{event.amountSpl} SPL</p>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              status === 'SETTLED'
                                ? 'success'
                                : status === 'PENDING' || status === 'SUBMITTED'
                                ? 'warning'
                                : 'error'
                            }
                          >
                            {status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-sm">
                            {event.attemptCount} attempt{event.attemptCount !== 1 ? 's' : ''}
                          </p>
                          {lastAttempt?.errorMessage && (
                            <p className="text-xs text-red-500 truncate max-w-xs">
                              {lastAttempt.errorMessage}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {status === 'FAILED' && (
                            <Button variant="secondary" size="sm">
                              Retry
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
