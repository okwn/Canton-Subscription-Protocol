'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getSubscribers, type Subscriber } from '@/lib/api';

export default function SubscribersPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['subscribers'],
    queryFn: () => getSubscribers({ pageSize: 50 }),
    staleTime: 30000,
  });

  if (isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Subscribers</h1>
            <p className="text-muted-foreground">Manage your subscribers</p>
          </div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>All Subscribers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Subscribers</h1>
            <p className="text-muted-foreground">Manage your subscribers</p>
          </div>
        </div>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <p className="text-red-600">Failed to load subscribers: {error.message}</p>
            <Button variant="secondary" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const subscribers = data?.data ?? [];
  const isEmpty = subscribers.length === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Subscribers</h1>
          <p className="text-muted-foreground">Manage your subscribers</p>
        </div>
      </div>

      {isEmpty ? (
        <Card>
          <CardContent className="pt-6">
            <div className="h-64 flex items-center justify-center text-muted-foreground border-2 border-dashed rounded-md">
              <div className="text-center">
                <p>No subscribers yet</p>
                <p className="text-sm">Share your checkout links to start acquiring subscribers</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>All Subscribers ({data?.pagination.total ?? 0})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Subscriber
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Status
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Plan
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Balance
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Next Billing
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {subscribers.map((subscriber: Subscriber) => (
                    <tr key={subscriber.id} className="border-b hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-medium">{subscriber.partyId}</p>
                          <p className="text-sm text-muted-foreground">
                            {subscriber.email ?? 'No email'}
                          </p>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            subscriber.status === 'ACTIVE'
                              ? 'success'
                              : subscriber.status === 'SUSPENDED'
                              ? 'warning'
                              : 'error'
                          }
                        >
                          {subscriber.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium">{subscriber.agreement?.plan?.name ?? 'N/A'}</p>
                        <p className="text-sm text-muted-foreground">
                          {subscriber.agreement?.plan?.monthlyFeeSpl ?? 0} SPL/month
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium">
                          {subscriber.agreement?.balanceSpl ?? 0} SPL
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        {subscriber.agreement?.nextBillingAt ? (
                          <p className="text-sm">
                            {new Date(subscriber.agreement.nextBillingAt).toLocaleDateString()}
                          </p>
                        ) : (
                          <p className="text-sm text-muted-foreground">N/A</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button variant="ghost" size="sm">
                          View Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
