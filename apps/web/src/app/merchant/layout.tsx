'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@canton/ui/button';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

const navItems = [
  { href: '/merchant', label: 'Overview' },
  { href: '/merchant/plans', label: 'Plans' },
  { href: '/merchant/checkout-links', label: 'Checkout Links' },
  { href: '/merchant/subscribers', label: 'Subscribers' },
  { href: '/merchant/billing', label: 'Billing' },
  { href: '/merchant/webhooks', label: 'Webhooks' },
  { href: '/merchant/debug', label: 'Debug' },
  { href: '/merchant/settings', label: 'Settings' },
];

function MerchantLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b bg-white">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">CP</span>
              </div>
              <span className="font-semibold text-lg">Merchant Portal</span>
            </div>
            <Link href="/">
              <Button variant="ghost" size="sm">
                ← Back to Home
              </Button>
            </Link>
          </div>
          <nav className="flex gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname === item.href
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-muted-foreground hover:bg-slate-100'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 py-6 px-4">
        <div className="container mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <MerchantLayoutContent>{children}</MerchantLayoutContent>
    </QueryClientProvider>
  );
}