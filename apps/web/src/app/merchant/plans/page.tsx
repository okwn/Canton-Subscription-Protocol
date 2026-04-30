'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getPlans, type Plan } from '@/lib/api';

export default function PlansPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['plans'],
    queryFn: () => getPlans({ pageSize: 50 }),
    staleTime: 30000,
  });

  if (isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Subscription Plans</h1>
            <p className="text-muted-foreground">Manage your subscription offerings</p>
          </div>
          <Button disabled>Create Plan</Button>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader>
                <div className="h-6 bg-slate-200 rounded w-1/3 mb-2" />
                <div className="h-4 bg-slate-200 rounded w-2/3" />
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((j) => (
                    <div key={j} className="h-4 bg-slate-200 rounded" />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Subscription Plans</h1>
            <p className="text-muted-foreground">Manage your subscription offerings</p>
          </div>
          <Button>Create Plan</Button>
        </div>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <p className="text-red-600">Failed to load plans: {error.message}</p>
            <Button variant="secondary" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const plans = data?.data ?? [];
  const isEmpty = plans.length === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Subscription Plans</h1>
          <p className="text-muted-foreground">Manage your subscription offerings</p>
        </div>
        <Button>Create Plan</Button>
      </div>

      {isEmpty ? (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center text-muted-foreground">
              <p className="text-lg mb-2">No plans yet</p>
              <p className="text-sm">Create your first subscription plan to get started</p>
              <Button className="mt-4">Create First Plan</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {plans.map((plan: Plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  <Badge variant={plan.status === 'ACTIVE' ? 'success' : 'default'}>
                    {plan.status}
                  </Badge>
                </div>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Monthly Fee</span>
                    <span className="font-semibold">{plan.monthlyFeeSpl} SPL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Minimum Deposit</span>
                    <span className="font-semibold">{plan.minimumDepositSpl} SPL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Billing Period</span>
                    <span className="font-semibold">{plan.billingPeriodDays} days</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Grace Period</span>
                    <span className="font-semibold">{plan.gracePeriodDays} days</span>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="gap-2">
                <Button variant="secondary" className="flex-1">
                  Edit
                </Button>
                <Button variant="ghost" className="flex-1">
                  View Subscribers
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
