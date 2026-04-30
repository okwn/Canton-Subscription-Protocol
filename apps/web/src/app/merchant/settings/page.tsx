'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { Button } from '@canton/ui/button';

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-gray-500">Operator configuration and network settings</p>
      </div>

      {/* Demo Mode Banner */}
      <Card className="border-yellow-200 bg-yellow-50">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <Badge variant="warning">DEMO MODE</Badge>
            <p className="text-sm text-yellow-800">You are connected to Canton Devnet. No real transactions will occur.</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Network Config */}
        <Card>
          <CardHeader><CardTitle>Network Configuration</CardTitle><CardDescription>Canton ledger connection settings</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {[
              { label: 'Network', value: 'DEVNET' },
              { label: 'Ledger ID', value: 'devnet' },
              { label: 'gRPC Address', value: 'localhost:6865' },
              { label: 'Operator Party', value: 'operator_party' },
              { label: 'DSO Party', value: 'dso' },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between"><span className="text-gray-500 text-sm">{label}</span><code className="text-sm bg-slate-100 px-2 py-0.5 rounded">{value}</code></div>
            ))}
          </CardContent>
        </Card>

        {/* Operator Config */}
        <Card>
          <CardHeader><CardTitle>Operator Settings</CardTitle><CardDescription>Your merchant configuration</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {[
              { label: 'Merchant ID', value: 'mch_merchant_001' },
              { label: 'Email', value: 'demo@merchant.example' },
              { label: 'Status', value: 'ACTIVE' },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between"><span className="text-gray-500 text-sm">{label}</span><code className="text-sm bg-slate-100 px-2 py-0.5 rounded">{value}</code></div>
            ))}
            <Button variant="secondary" className="w-full mt-2">Edit Profile</Button>
          </CardContent>
        </Card>

        {/* Webhooks */}
        <Card>
          <CardHeader><CardTitle>Webhook Endpoints</CardTitle><CardDescription>Notification URLs for events</CardDescription></CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-4">No webhook endpoints configured.</p>
            <Button variant="secondary">Configure Webhook</Button>
          </CardContent>
        </Card>

        {/* Danger Zone */}
        <Card className="border-red-200">
          <CardHeader><CardTitle className="text-red-600">Danger Zone</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Button variant="destructive" className="w-full">Reset Demo Data</Button>
            <p className="text-xs text-gray-500">This will clear all test data and reset the database.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
