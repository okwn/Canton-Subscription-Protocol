'use client';

import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { Input } from '@canton/ui/input';
import { getSubscriptionStatus, topupBalance, type SubscriptionStatus } from '@/lib/api';

type State = SubscriptionStatus['state'];

const STATE_CONFIG: Record<State, { label: string; variant: 'success' | 'warning' | 'error' | 'default'; description: string }> = {
  pending: {
    label: 'Pending',
    variant: 'warning',
    description: 'Your subscription is being set up on the ledger.',
  },
  active: {
    label: 'Active',
    variant: 'success',
    description: 'Your subscription is active. Payments will be collected automatically.',
  },
  low_deposit: {
    label: 'Low Balance',
    variant: 'warning',
    description: 'Your balance is below the monthly fee. Please top up to avoid service interruption.',
  },
  payment_failed: {
    label: 'Payment Failed',
    variant: 'error',
    description: 'A payment could not be processed. Please top up and retry.',
  },
  grace_period: {
    label: 'Grace Period',
    variant: 'warning',
    description: 'Payment is overdue. Service will be suspended after the grace period ends.',
  },
  revoked: {
    label: 'Revoked',
    variant: 'error',
    description: 'This subscription has been cancelled or revoked.',
  },
};

function StatusCard({ status }: { status: SubscriptionStatus }) {
  const config = STATE_CONFIG[status.state];
  const queryClient = useQueryClient();
  const [topupAmount, setTopupAmount] = useState('');
  const [showTopup, setShowTopup] = useState(false);

  const topupMutation = useMutation({
    mutationFn: (amount: number) => topupBalance(status.subscriptionId, amount),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription-status', status.subscriptionId] });
      setShowTopup(false);
      setTopupAmount('');
    },
    onError: (err: Error) => alert(err.message),
  });

  const handleTopup = () => {
    const amount = Number(topupAmount);
    if (!amount || amount <= 0) return;
    topupMutation.mutate(amount);
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <Card className={`border-${config.variant === 'success' ? 'green' : config.variant === 'error' ? 'red' : 'yellow'}-200`}>
        <CardContent className="pt-6">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
              config.variant === 'success' ? 'bg-green-100' :
              config.variant === 'error' ? 'bg-red-100' : 'bg-yellow-100'
            }`}>
              {config.variant === 'success' && (
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
              {config.variant === 'warning' && (
                <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              {config.variant === 'error' && (
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-lg font-bold">{config.label}</h2>
                <Badge variant={config.variant}>{status.status}</Badge>
              </div>
              <p className="text-sm text-slate-600">{config.description}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Subscription Details */}
        <Card>
          <CardHeader>
            <CardTitle>Subscription Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Plan</span>
              <span className="font-medium">{status.plan.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Monthly Fee</span>
              <span className="font-medium">{status.plan.monthlyFeeSpl} SPL</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Current Balance</span>
              <span className={`font-bold ${status.balanceSpl < status.plan.monthlyFeeSpl ? 'text-red-600' : 'text-green-600'}`}>
                {status.balanceSpl} SPL
              </span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Total Billed</span>
              <span className="font-medium">{status.totalBilledSpl} SPL</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Next Billing</span>
              <span className="font-medium">
                {status.nextBillingAt
                  ? new Date(status.nextBillingAt).toLocaleDateString()
                  : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Current Period Ends</span>
              <span className="font-medium">
                {status.currentPeriodEnd
                  ? new Date(status.currentPeriodEnd).toLocaleDateString()
                  : 'N/A'}
              </span>
            </div>
          </CardContent>
          {status.state !== 'revoked' && (
            <CardFooter>
              {showTopup ? (
                <div className="flex gap-2 w-full">
                  <Input
                    type="number"
                    placeholder="Amount (SPL)"
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                    className="flex-1"
                    min={1}
                  />
                  <Button onClick={handleTopup} disabled={!topupAmount || topupMutation.isPending}>
                    {topupMutation.isPending ? 'Topping up...' : 'Top Up'}
                  </Button>
                  <Button variant="ghost" onClick={() => setShowTopup(false)}>Cancel</Button>
                </div>
              ) : (
                <Button variant="secondary" className="w-full" onClick={() => setShowTopup(true)}>
                  Top Up Balance
                </Button>
              )}
            </CardFooter>
          )}
        </Card>

        {/* Merchant Info */}
        <Card>
          <CardHeader>
            <CardTitle>Merchant</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Name</span>
              <span className="font-medium">{status.merchant.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Operator Party</span>
              <code className="text-xs bg-slate-100 px-2 py-0.5 rounded">{status.merchant.operatorPartyId}</code>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Your Party</span>
              <code className="text-xs bg-slate-100 px-2 py-0.5 rounded">{status.subscriber.partyId.slice(0, 16)}...</code>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Email</span>
              <span className="font-medium">{status.subscriber.email ?? 'Not provided'}</span>
            </div>
          </CardContent>
          {status.checkoutSlug && (
            <CardFooter>
              <Link href={`/checkout/${status.checkoutSlug}`} className="w-full">
                <Button variant="ghost" className="w-full">View Checkout Link</Button>
              </Link>
            </CardFooter>
          )}
        </Card>
      </div>

      {/* Ledger Info */}
      {status.ledgerContractId && (
        <Card>
          <CardHeader>
            <CardTitle>Ledger Information</CardTitle>
            <CardDescription>On-chain contract details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Agreement Contract ID</span>
              <code className="text-xs bg-slate-100 px-2 py-0.5 rounded font-mono">
                {status.ledgerContractId.slice(0, 24)}...
              </code>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Billing Period</span>
              <span className="font-medium">{status.plan.billingPeriodDays} days</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Grace Period</span>
              <span className="font-medium">{status.plan.gracePeriodDays} days</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Latest Billing Attempt */}
      {status.latestBillingAttempt && (
        <Card>
          <CardHeader>
            <CardTitle>Latest Billing Attempt</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Status</span>
              <Badge variant={
                status.latestBillingAttempt.status === 'SETTLED' ? 'success' :
                status.latestBillingAttempt.status === 'FAILED' ? 'error' :
                status.latestBillingAttempt.status === 'INSUFFICIENT_BALANCE' ? 'warning' :
                'default'
              }>
                {status.latestBillingAttempt.status.replace(/_/g, ' ')}
              </Badge>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Amount</span>
              <span className="font-medium">{status.latestBillingAttempt.amountSpl} SPL</span>
            </div>
            {status.latestBillingAttempt.errorMessage && (
              <div className="p-3 bg-red-50 rounded-lg border border-red-200">
                <p className="text-xs text-red-700 font-medium mb-1">Error:</p>
                <p className="text-xs text-red-600">{status.latestBillingAttempt.errorMessage}</p>
              </div>
            )}
            {status.latestBillingAttempt.processedAt && (
              <div className="flex justify-between py-2">
                <span className="text-slate-500">Processed At</span>
                <span className="font-medium">
                  {new Date(status.latestBillingAttempt.processedAt).toLocaleString()}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Billing History */}
      {status.billingCycles.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Billing History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {status.billingCycles.map((cycle) => {
                const lastAttempt = cycle.attempts[0];
                return (
                  <div key={cycle.id} className="flex items-center justify-between py-3 border-b last:border-0">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">
                          {new Date(cycle.periodStart).toLocaleDateString()} – {new Date(cycle.periodEnd).toLocaleDateString()}
                        </span>
                        <Badge variant={cycle.isClosed ? 'default' : 'warning'}>{cycle.isClosed ? 'Closed' : 'Open'}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        Scheduled: {new Date(cycle.scheduledAt).toLocaleDateString()}
                      </p>
                      {lastAttempt && (
                        <p className="text-xs">
                          Last attempt:{' '}
                          <span className={
                            lastAttempt.status === 'SETTLED' ? 'text-green-600' :
                            lastAttempt.status === 'FAILED' ? 'text-red-600' : 'text-yellow-600'
                          }>
                            {lastAttempt.status.replace(/_/g, ' ')}
                          </span>
                          {' '}— {lastAttempt.amountSpl} SPL
                        </p>
                      )}
                    </div>
                    <span className="font-semibold">{cycle.amountSpl} SPL</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ledger Event Log */}
      {status.ledgerEvents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Ledger Event Log</CardTitle>
            <CardDescription>Recent on-chain events for this subscription</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {status.ledgerEvents.map((event) => (
                <div key={event.id} className="flex items-center justify-between py-2 border-b last:border-0 text-sm">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${
                      event.status === 'processed' ? 'bg-green-500' : 'bg-yellow-500'
                    }`} />
                    <div>
                      <p className="font-medium">{event.templateName}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(event.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant={event.status === 'processed' ? 'success' : 'warning'}>{event.status}</Badge>
                    {event.txHash && (
                      <p className="text-xs text-slate-500 mt-1 font-mono">
                        {event.txHash.slice(0, 12)}...
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function CheckoutStatusPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const searchParams = useSearchParams();
  const subscriptionId = searchParams.get('sid');

  const { data: status, isLoading, error, refetch } = useQuery({
    queryKey: ['subscription-status', subscriptionId],
    queryFn: () => getSubscriptionStatus(subscriptionId!),
    enabled: !!subscriptionId,
    refetchInterval: 30000, // Poll every 30s for updates
    staleTime: 10000,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">CP</span>
              </div>
              <span className="font-semibold text-lg">Subscription Status</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            {subscriptionId && (
              <Button variant="ghost" size="sm" onClick={() => refetch()}>
                Refresh
              </Button>
            )}
            <Link href="/">
              <Button variant="ghost" size="sm">Home</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="py-8 px-4">
        <div className="max-w-4xl mx-auto">
          {isLoading && <StatusSkeleton />}
          {error && (
            <Card className="max-w-4xl mx-auto">
              <CardContent className="pt-6">
                <div className="text-center py-8">
                  <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
                    <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2">Failed to Load Status</h2>
                  <p className="text-sm text-slate-500 mb-4">{error instanceof Error ? error.message : 'Unknown error'}</p>
                  <Button onClick={() => refetch()}>Retry</Button>
                </div>
              </CardContent>
            </Card>
          )}
          {!isLoading && !error && !status && !subscriptionId && (
            <Card className="max-w-4xl mx-auto">
              <CardContent className="pt-6">
                <div className="text-center py-8">
                  <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center">
                    <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2">No Subscription ID</h2>
                  <p className="text-sm text-slate-500 mb-4">
                    Please open this page from your checkout confirmation or subscription email.
                  </p>
                  <Link href="/">
                    <Button>Go Home</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}
          {!isLoading && !error && status && <StatusCard status={status} />}
        </div>
      </main>
    </div>
  );
}

function StatusSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-slate-200 animate-pulse" />
            <div className="space-y-2">
              <div className="h-6 w-32 bg-slate-200 rounded animate-pulse" />
              <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="grid md:grid-cols-2 gap-6">
        <Card><CardContent className="pt-6"><div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="h-6 bg-slate-100 rounded animate-pulse" />)}</div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="h-6 bg-slate-100 rounded animate-pulse" />)}</div></CardContent></Card>
      </div>
    </div>
  );
}
