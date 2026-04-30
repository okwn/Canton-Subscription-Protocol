'use client';

import { Button } from '@canton/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@canton/ui/card';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b bg-white">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CP</span>
            </div>
            <span className="font-semibold text-lg">Canton Subscription Protocol</span>
            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
              Demo
            </span>
          </div>
          <nav className="flex items-center gap-3">
            <Link href="/merchant">
              <Button variant="ghost" size="sm">Merchant Portal</Button>
            </Link>
            <Link href="/checkout/subscribe-basic">
              <Button size="sm">Subscribe Now</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero — for hackathon jury: instant comprehension */}
      <section className="flex-1 flex items-center justify-center py-20 px-4">
        <div className="container mx-auto text-center max-w-3xl">
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-700 text-sm px-3 py-1 rounded-full mb-6">
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
            Hackathon MVP — Live Demo Available
          </div>
          <h1 className="text-5xl font-bold tracking-tight mb-6">
            Recurring SPL Payments via<br />
            <span className="text-blue-600">Canton Commercial Agreements</span>
          </h1>
          <p className="text-xl text-muted-foreground mb-4">
            Merchants define subscription plans. Subscribers deposit SPL via Loop Wallet.
            The billing worker collects automatically — with idempotency keys and exponential backoff retry.
          </p>
          <p className="text-sm text-slate-400 mb-8">
            No payment processor. No custodial risk. Direct ledger settlement.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/checkout/subscribe-basic">
              <Button size="lg">See Subscriber Checkout</Button>
            </Link>
            <Link href="/merchant">
              <Button size="lg" variant="secondary">
                Merchant Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works — concrete, not abstract */}
      <section className="py-20 px-4 bg-slate-50">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-3xl font-bold text-center mb-12">The Flow</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <Card>
              <CardHeader>
                <div className="text-3xl mb-2">🔗</div>
                <CardTitle>1. Checkout Link</CardTitle>
                <CardDescription>
                  Merchant shares a public URL. Subscriber sees plan terms — no wallet needed yet.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-xs font-mono bg-slate-100 p-2 rounded">
                  /checkout/subscribe-basic<br />
                  <span className="text-green-600">Plan: 10 SPL/month</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="text-3xl mb-2">👛</div>
                <CardTitle>2. Loop Wallet Connect</CardTitle>
                <CardDescription>
                  Subscriber connects their Loop Wallet. Subscriber and agreement records created in DB.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-xs font-mono bg-slate-100 p-2 rounded">
                  wallet.connect()<br />
                  <span className="text-green-600">Connected: alice_party</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="text-3xl mb-2">⚡</div>
                <CardTitle>3. Auto Billing</CardTitle>
                <CardDescription>
                  Worker exercises <code className="text-xs bg-slate-100 px-1 rounded">CommercialAgreement_BillBaseFee</code> on schedule. Exponential backoff on failure.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-xs font-mono bg-slate-100 p-2 rounded">
                  bill_cycle_001<br />
                  <span className="text-green-600">SETTLED — idempotency key set</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Key guarantees — important for judges */}
      <section className="py-16 px-4">
        <div className="container mx-auto max-w-4xl">
          <h2 className="text-2xl font-bold text-center mb-8">Built-In Guarantees</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {[
              {
                icon: '🔒',
                title: 'Double-Charge Prevention',
                desc: 'Each billing attempt uses a deterministic idempotency key. Same key = same charge. Ledger-level deduplication too.',
              },
              {
                icon: '🔄',
                title: 'Exponential Backoff Retry',
                desc: '1 min → 5 min → 30 min. No thundering herd. Max 4 attempts before subscription fails.',
              },
              {
                icon: '👁',
                title: 'Ledger Event Verification',
                desc: 'Every billing attempt traced via request ID, correlation ID, and idempotency key. Explorer integration for read-only verification.',
              },
              {
                icon: '📡',
                title: 'Graceful Degradation',
                desc: 'Explorer unavailable? Wallet not connected? UI shows exactly what is verified on ledger vs. what is pending sync.',
              },
            ].map(({ icon, title, desc }) => (
              <div key={title} className="flex gap-4 p-4 border rounded-lg">
                <span className="text-2xl">{icon}</span>
                <div>
                  <h3 className="font-semibold mb-1">{title}</h3>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tech stack for judges */}
      <section className="py-12 px-4 border-t bg-slate-50">
        <div className="container mx-auto max-w-2xl text-center">
          <h2 className="text-lg font-semibold mb-4">Built With</h2>
          <div className="flex flex-wrap justify-center gap-2">
            {['Next.js 15', 'Fastify', 'Prisma + PostgreSQL', 'Canton Ledger', 'Loop Wallet SDK', 'Pino Logging', 'Zod', 'TypeScript'].
              map((tech) => (
                <span key={tech} className="text-xs bg-white border px-2 py-1 rounded-full text-slate-600">
                  {tech}
                </span>
              ))}
          </div>
        </div>
      </section>

      <footer className="border-t py-6">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          Canton Subscription Protocol v0.1.0 — Hackathon MVP
        </div>
      </footer>
    </main>
  );
}
