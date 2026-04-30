'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getMerchantDashboard } from '@/lib/api';

function StatCard({ label, value, suffix = '', variant = 'default' }: { label: string; value: number | string; suffix?: string; variant?: 'default' | 'success' | 'warning' | 'error' }) {
  const colors = { default: 'text-gray-900', success: 'text-green-600', warning: 'text-yellow-600', error: 'text-red-600' };
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-gray-500">{label}</CardTitle></CardHeader>
      <CardContent><div className={`text-3xl font-bold ${colors[variant]}`}>{value}{suffix}</div></CardContent>
    </Card>
  );
}

export default function MerchantDashboardPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['merchant-dashboard'],
    queryFn: getMerchantDashboard,
    staleTime: 30000,
  });

  if (isLoading) return <DashboardSkeleton />;
  if (error) return <div className="p-4 text-red-600">Failed to load dashboard: {error.message} <button onClick={() => refetch()} className="underline ml-2">Retry</button></div>;

  const { summary, lowBalanceAlerts, recentBillings, topPlans } = data ?? {
    summary: { activeSubscriptions: 0, totalSubscribers: 0, mrrSpl: 0, failedBillingLast30Days: 0, lowBalanceAlertCount: 0 },
    lowBalanceAlerts: [],
    recentBillings: [],
    topPlans: [],
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-gray-500">Merchant overview and key metrics</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Active Subscriptions" value={summary.activeSubscriptions} />
        <StatCard label="Total Subscribers" value={summary.totalSubscribers} />
        <StatCard label="MRR (SPL)" value={summary.mrrSpl} suffix=" SPL" variant="success" />
        <StatCard label="Failed Billings (30d)" value={summary.failedBillingLast30Days} variant={summary.failedBillingLast30Days > 0 ? 'error' : 'default'} />
        <StatCard label="Low Balance Alerts" value={summary.lowBalanceAlertCount} variant={summary.lowBalanceAlertCount > 0 ? 'warning' : 'default'} />
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Top Plans */}
        <Card className="md:col-span-1">
          <CardHeader><CardTitle>Top Plans</CardTitle></CardHeader>
          <CardContent>
            {topPlans.length === 0 ? <p className="text-gray-400 text-sm">No plans yet</p> : (
              <div className="space-y-3">
                {topPlans.map((plan) => (
                  <div key={plan.id} className="flex justify-between items-center">
                    <div><p className="font-medium text-sm">{plan.name}</p><p className="text-xs text-gray-500">{plan.subscriberCount} subscribers</p></div>
                    <Badge>{plan.monthlyFeeSpl} SPL</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Low Balance Alerts */}
        <Card className="md:col-span-2">
          <CardHeader><CardTitle className="flex items-center gap-2">Low Balance Alerts <Badge variant="warning">{lowBalanceAlerts.length}</Badge></CardTitle></CardHeader>
          <CardContent>
            {lowBalanceAlerts.length === 0 ? <p className="text-gray-400 text-sm">No low balance alerts</p> : (
              <div className="space-y-3">
                {lowBalanceAlerts.map((alert) => (
                  <div key={alert.agreementId} className="flex justify-between items-center p-3 bg-yellow-50 rounded-lg border border-yellow-100">
                    <div>
                      <p className="font-medium text-sm">{alert.subscriberPartyId}</p>
                      <p className="text-xs text-gray-500">Balance: {alert.currentBalanceSpl} SPL · Needs: {alert.monthlyFeeSpl} SPL</p>
                    </div>
                    <Badge variant="warning">-{alert.shortfallSpl} SPL</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Billing */}
      <Card>
        <CardHeader><CardTitle>Recent Billing Activity</CardTitle></CardHeader>
        <CardContent>
          {recentBillings.length === 0 ? <p className="text-gray-400 text-sm">No billing activity yet</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-gray-500">
                  <th className="py-2 pr-4">Subscriber</th><th className="py-2 pr-4">Plan</th><th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Scheduled</th><th className="py-2">Status</th>
                </tr></thead>
                <tbody>
                  {recentBillings.map((b) => (
                    <tr key={b.id} className="border-b">
                      <td className="py-2 pr-4 font-mono text-xs">{b.subscriberPartyId.slice(0, 12)}...</td>
                      <td className="py-2 pr-4">{b.planName}</td>
                      <td className="py-2 pr-4 font-semibold">{b.amountSpl} SPL</td>
                      <td className="py-2 pr-4 text-gray-500">{new Date(b.scheduledAt).toLocaleDateString()}</td>
                      <td className="py-2"><Badge variant={b.status === 'SETTLED' ? 'success' : b.status === 'PENDING' ? 'warning' : 'error'}>{b.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-48 bg-slate-200 rounded animate-pulse" />
      <div className="grid grid-cols-5 gap-4">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 bg-slate-100 rounded animate-pulse" />)}</div>
    </div>
  );
}
