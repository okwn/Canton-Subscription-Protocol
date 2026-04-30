'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';

export default function StatusPage() {
  const params = useParams();
  const subscriptionId = params.subscriptionId as string;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CP</span>
            </div>
            <span className="font-semibold text-lg">Subscription Status</span>
          </div>
          <Link href="/">
            <Button variant="ghost" size="sm">
              ← Back
            </Button>
          </Link>
        </div>
      </header>

      {/* Status Content */}
      <main className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="container mx-auto max-w-lg">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="success">Active</Badge>
              </div>
              <CardTitle>Subscription Details</CardTitle>
              <CardDescription>ID: {subscriptionId}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Plan</span>
                <span className="font-semibold">Basic Plan</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Status</span>
                <Badge variant="success">Active</Badge>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Balance</span>
                <span className="font-semibold">50 SPL</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Next Billing</span>
                <span className="font-semibold">in 30 days</span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-muted-foreground">Monthly Fee</span>
                <span className="font-semibold">10 SPL</span>
              </div>
            </CardContent>
            <CardFooter className="flex-col gap-3">
              <Button className="w-full" variant="secondary">
                Top Up Balance
              </Button>
              <Button className="w-full" variant="ghost">
                View Billing History
              </Button>
            </CardFooter>
          </Card>

          {/* Ledger Info */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">Ledger Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Agreement ID</span>
                  <span className="font-mono text-xs">{subscriptionId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Network</span>
                  <span>Devnet</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Invoice</span>
                  <span>None yet</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
