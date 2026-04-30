'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { getWebhookDeliveries, getWebhookEndpoints } from '@/lib/api';

function DeliveryStatusBadge({ success }: { success: boolean }) {
  return success ? (
    <Badge variant="success">2xx Success</Badge>
  ) : (
    <Badge variant="error">Failed</Badge>
  );
}

function EndpointStatusBadge({ isActive, failureCount }: { isActive: boolean; failureCount: number }) {
  if (!isActive) return <Badge variant="outline">Inactive</Badge>;
  if (failureCount > 3) return <Badge variant="error">Failing</Badge>;
  if (failureCount > 0) return <Badge variant="warning">Degraded</Badge>;
  return <Badge variant="success">Healthy</Badge>;
}

export default function WebhooksPage() {
  const { data: deliveriesData, isLoading: deliveriesLoading } = useQuery({
    queryKey: ['webhook-deliveries'],
    queryFn: () => getWebhookDeliveries({ pageSize: 100 }),
    staleTime: 15000,
  });

  const { data: endpointsData, isLoading: endpointsLoading } = useQuery({
    queryKey: ['webhook-endpoints'],
    queryFn: getWebhookEndpoints,
    staleTime: 60000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Webhook Deliveries</h1>
        <p className="text-muted-foreground text-sm">
          Delivery log and endpoint status — Source: local_db
        </p>
      </div>

      {/* Endpoint Summary Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {endpointsLoading
          ? [1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <div className="h-4 w-32 bg-slate-100 rounded animate-pulse" />
                </CardHeader>
                <CardContent>
                  <div className="h-12 bg-slate-100 rounded animate-pulse" />
                </CardContent>
              </Card>
            ))
          : endpointsData?.map((endpoint) => (
              <Card key={endpoint.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base truncate max-w-[200px]" title={endpoint.url}>
                      {endpoint.url}
                    </CardTitle>
                    <EndpointStatusBadge
                      isActive={endpoint.isActive}
                      failureCount={endpoint.failureCount}
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total deliveries</span>
                    <span className="font-medium">{endpoint.deliveryCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Last delivery</span>
                    <span className="font-medium">
                      {endpoint.lastDeliveryAt
                        ? new Date(endpoint.lastDeliveryAt).toLocaleTimeString()
                        : 'Never'}
                    </span>
                  </div>
                  {endpoint.lastError && (
                    <div className="p-2 bg-red-50 border border-red-200 rounded text-red-700 truncate">
                      {endpoint.lastError}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {endpoint.events.map((event) => (
                      <Badge key={event} variant="outline" className="text-xs">
                        {event}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}

        {!endpointsLoading && (!endpointsData || endpointsData.length === 0) && (
          <div className="col-span-full text-center py-8 text-muted-foreground text-sm">
            No webhook endpoints configured.
          </div>
        )}
      </div>

      {/* Delivery Log */}
      <Card>
        <CardHeader>
          <CardTitle>Delivery Log</CardTitle>
          <CardDescription>Source: local_db</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {deliveriesLoading ? (
            <div className="p-6 space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : deliveriesData?.data.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground text-sm">
              No deliveries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="text-left p-3 font-medium text-muted-foreground">Time</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Event</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Endpoint</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Status</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Duration</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Delivery ID</th>
                    <th className="text-left p-3 font-medium text-muted-foreground">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveriesData?.data.map((delivery) => (
                    <tr key={delivery.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-3 font-mono text-muted-foreground">
                        {new Date(delivery.createdAt).toLocaleTimeString()}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-xs">
                          {delivery.eventType}
                        </Badge>
                      </td>
                      <td className="p-3 truncate max-w-[200px] text-muted-foreground" title={delivery.endpointUrl}>
                        {delivery.endpointUrl}
                      </td>
                      <td className="p-3">
                        <DeliveryStatusBadge success={delivery.success} />
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {delivery.durationMs !== null ? `${delivery.durationMs}ms` : '—'}
                      </td>
                      <td className="p-3 font-mono text-muted-foreground">
                        {delivery.deliveryId}
                      </td>
                      <td className="p-3 text-red-600 max-w-[200px] truncate">
                        {delivery.errorMessage ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pagination info */}
      {deliveriesData && (
        <p className="text-xs text-muted-foreground text-center">
          Showing {deliveriesData.data.length} of {deliveriesData.pagination.total} deliveries
        </p>
      )}
    </div>
  );
}
