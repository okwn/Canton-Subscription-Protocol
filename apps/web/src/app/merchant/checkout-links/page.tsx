'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { Input } from '@canton/ui/input';
import { getCheckoutLinks, createCheckoutLink, deleteCheckoutLink, type CheckoutLink } from '@/lib/api';

export default function CheckoutLinksPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['checkout-links'],
    queryFn: () => getCheckoutLinks({ pageSize: 50 }),
    staleTime: 30000,
  });

  const createMutation = useMutation({
    mutationFn: createCheckoutLink,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['checkout-links'] }); setShowCreate(false); setNewSlug(''); },
    onError: (err: Error) => alert(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCheckoutLink,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['checkout-links'] }),
    onError: (err: Error) => alert(err.message),
  });

  const links = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold">Checkout Links</h1><p className="text-gray-500">Manage subscription checkout URLs</p></div>
        <Button onClick={() => setShowCreate(true)}>Create Link</Button>
      </div>

      {showCreate && (
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader><CardTitle>Create Checkout Link</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <Input label="Plan ID" value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)} placeholder="pln_basic_001" />
              <Input label="Slug (URL path)" value={newSlug} onChange={(e) => setNewSlug(e.target.value)} placeholder="my-subscription" />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => createMutation.mutate({ planId: selectedPlan, slug: newSlug })} disabled={!selectedPlan || !newSlug}>Create</Button>
              <Button variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-24 bg-slate-100 rounded animate-pulse" />)}</div>
       : error ? <div className="text-red-600">Error: {error.message} <button onClick={() => refetch()} className="underline">Retry</button></div>
       : links.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-gray-500">No checkout links yet. Create one to start acquiring subscribers.</CardContent></Card>
      ) : (
        <div className="space-y-4">
          {links.map((link: CheckoutLink) => (
            <Card key={link.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="font-mono text-sm bg-slate-100 px-2 py-1 rounded">/{link.slug}</span>
                      <Badge variant={link.isActive ? 'success' : 'default'}>{link.isActive ? 'Active' : 'Inactive'}</Badge>
                    </div>
                    <div className="grid grid-cols-4 gap-4 text-sm text-gray-500">
                      <div>Plan: <span className="font-medium text-gray-900">{link.plan.name}</span></div>
                      <div>Fee: <span className="font-medium text-gray-900">{link.plan.monthlyFeeSpl} SPL/mo</span></div>
                      <div>Visits: <span className="font-medium text-gray-900">{link.visitCount}</span></div>
                      <div>Subs: <span className="font-medium text-gray-900">{link.subscriptionCount}</span></div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/checkout/${link.slug}`)}>Copy URL</Button>
                    <Button variant="destructive" size="sm" onClick={() => { if (confirm('Delete this link?')) deleteMutation.mutate(link.id); }}>Delete</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
