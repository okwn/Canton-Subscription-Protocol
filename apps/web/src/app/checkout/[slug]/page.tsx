'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@canton/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@canton/ui/card';
import { Badge } from '@canton/ui/badge';
import { Input } from '@canton/ui/input';
import { getCheckoutLinkBySlug, subscribeToPlan, type CheckoutLink } from '@/lib/api';
import { useSimulatedWallet } from '@/hooks/useSimulatedWallet';

// User-friendly error messages mapped from error codes
const ERROR_MESSAGES: Record<string, string> = {
  NOT_FOUND: 'Checkout link not found',
  PLAN_INACTIVE: 'This plan is not currently available',
  ALREADY_SUBSCRIBED: 'You already have an active subscription to this plan',
  INSUFFICIENT_BALANCE: 'Insufficient balance in your wallet',
  INSUFFICIENT_HOLDINGS: 'Not enough SPL tokens to complete this transaction',
  SESSION_EXPIRED: 'Your wallet session has expired. Please reconnect.',
  USER_REJECTED: 'Transaction was rejected. Please try again.',
  NETWORK_ERROR: 'Network error. Please check your connection and try again.',
  TIMEOUT: 'Transaction timed out. Please try again.',
  UNKNOWN: 'An unexpected error occurred. Please try again.',
};

function getUserMessage(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as any).code as string | undefined;
    if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
    // Check error message content
    for (const [key, msg] of Object.entries(ERROR_MESSAGES)) {
      if (error.message.includes(key)) return msg;
    }
    return error.message;
  }
  return ERROR_MESSAGES['UNKNOWN'] ?? 'An unexpected error occurred. Please try again.';
}

type Step = 'plan' | 'wallet' | 'summary' | 'processing' | 'success' | 'error';

export default function CheckoutPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();

  // Checkout state
  const [step, setStep] = useState<Step>('plan');
  const [selectedDeposit, setSelectedDeposit] = useState<number>(0);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  // Wallet
  const wallet = useSimulatedWallet();

  // Fetch checkout link data (available without wallet)
  const { data: checkoutLink, isLoading, error: loadError } = useQuery({
    queryKey: ['checkout', slug],
    queryFn: () => getCheckoutLinkBySlug(slug),
    staleTime: 60000,
  });

  useEffect(() => {
    if (checkoutLink) {
      setSelectedDeposit(checkoutLink.suggestedDepositSpl);
    }
  }, [checkoutLink]);

  // Step navigation
  const goTo = (s: Step) => {
    setStep(s);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle wallet connect
  const handleConnect = async () => {
    try {
      await wallet.connect();
      if (wallet.session) {
        goTo('summary');
      }
    } catch (err) {
      setError(getUserMessage(err));
      goTo('error');
    }
  };

  // Handle subscription
  const handleSubscribe = async () => {
    if (!wallet.session || !checkoutLink) return;

    const required = selectedDeposit;
    const { sufficient, available } = await wallet.hasEnoughBalance(required);

    if (!sufficient) {
      setError(
        `Insufficient balance. You need ${required} SPL but have ${available} SPL. ` +
        `Please top up your wallet with at least ${required - available} more SPL.`
      );
      goTo('error');
      return;
    }

    goTo('processing');

    try {
      // Step 1: Simulate signing message
      await new Promise((r) => setTimeout(r, 800));

      // Step 2: Submit accept + topup transaction
      const result = await wallet.submitTransaction(
        'CommercialAgreementOfferAcceptAndTopup',
        'AcceptAndTopup',
        {
          subscriber: wallet.session.partyId,
          topupAmountSPL: selectedDeposit.toString(),
          offerId: checkoutLink.plan.id,
        }
      );
      setTxHash(result.txHash);

      // Step 3: Create subscription in backend
      const subResult = await subscribeToPlan(slug, {
        subscriberPartyId: wallet.session.partyId,
        subscriberEmail: email || undefined,
        topupAmountSpl: selectedDeposit,
      });

      setSubscriptionId(subResult.subscriptionId);
      goTo('success');
    } catch (err) {
      setError(getUserMessage(err));
      goTo('error');
    }
  };

  // Retry from error
  const handleRetry = () => {
    if (!wallet.session) {
      goTo('wallet');
    } else {
      handleSubscribe();
    }
  };

  // Loading state
  if (isLoading) {
    return <CheckoutSkeleton />;
  }

  // Error loading checkout link
  if (loadError || !checkoutLink) {
    return (
      <CheckoutLayout>
        <Card className="max-w-lg mx-auto">
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-lg font-semibold mb-2">Checkout Link Not Available</h2>
              <p className="text-gray-500 text-sm mb-4">
                {loadError instanceof Error ? loadError.message : 'This checkout link may be invalid or expired.'}
              </p>
              <Link href="/">
                <Button variant="secondary">Go Home</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </CheckoutLayout>
    );
  }

  return (
    <CheckoutLayout>
      <div className="max-w-lg mx-auto space-y-6">
        {/* Progress Stepper */}
        <CheckoutStepper currentStep={step} />

        {/* STEP: PLAN DETAILS */}
        {step === 'plan' && (
          <PlanStep
            checkoutLink={checkoutLink}
            selectedDeposit={selectedDeposit}
            email={email}
            onDepositChange={setSelectedDeposit}
            onEmailChange={setEmail}
            onContinue={() => goTo('wallet')}
          />
        )}

        {/* STEP: CONNECT WALLET */}
        {step === 'wallet' && (
          <WalletStep
            isConnecting={wallet.isConnecting}
            onConnect={handleConnect}
            onBack={() => goTo('plan')}
          />
        )}

        {/* STEP: SUMMARY + ACCEPT */}
        {step === 'summary' && wallet.session && (
          <SummaryStep
            checkoutLink={checkoutLink}
            selectedDeposit={selectedDeposit}
            session={wallet.session}
            holdings={wallet.holdings}
            onAccept={handleSubscribe}
            onBack={() => goTo('wallet')}
            onDisconnect={() => {
              wallet.disconnect();
              goTo('wallet');
            }}
          />
        )}

        {/* STEP: PROCESSING */}
        {step === 'processing' && (
          <ProcessingStep txHash={txHash} />
        )}

        {/* STEP: SUCCESS */}
        {step === 'success' && subscriptionId && (
          <SuccessStep
            subscriptionId={subscriptionId}
            checkoutSlug={slug}
            planName={checkoutLink.plan.name}
          />
        )}

        {/* STEP: ERROR */}
        {step === 'error' && (
          <ErrorStep
            message={error ?? 'An unexpected error occurred'}
            onRetry={handleRetry}
            onBack={() => goTo('plan')}
            canRetry={wallet.session?.connected ?? false}
          />
        )}
      </div>
    </CheckoutLayout>
  );
}

// ============================================
// LAYOUT
// ============================================

function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CP</span>
            </div>
            <span className="font-semibold text-lg">Canton Subscription</span>
          </div>
          <Link href="/">
            <Button variant="ghost" size="sm">Cancel</Button>
          </Link>
        </div>
      </header>
      <main className="py-8 px-4">
        <div className="max-w-lg mx-auto">{children}</div>
      </main>
    </div>
  );
}

// ============================================
// STEPPER
// ============================================

function CheckoutStepper({ currentStep }: { currentStep: Step }) {
  const steps = [
    { id: 'plan', label: 'Plan' },
    { id: 'wallet', label: 'Wallet' },
    { id: 'summary', label: 'Review' },
    { id: 'processing', label: 'Processing' },
  ];

  const stepIndex = steps.findIndex((s) => s.id === currentStep);

  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {steps.map((step, idx) => {
        const isActive = idx === stepIndex;
        const isPast = idx < stepIndex;
        const isProcessing = step.id === 'processing' && currentStep === 'processing';

        return (
          <div key={step.id} className="flex items-center gap-2">
            <div className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-medium transition-colors ${
              isPast ? 'bg-blue-600 text-white' :
              isActive || isProcessing ? 'bg-blue-600 text-white animate-pulse' :
              'bg-slate-200 text-slate-500'
            }`}>
              {isPast ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                idx + 1
              )}
            </div>
            <span className={`text-sm hidden sm:block ${isActive ? 'text-blue-600 font-medium' : 'text-slate-400'}`}>
              {step.label}
            </span>
            {idx < steps.length - 1 && (
              <div className={`w-8 h-0.5 ${isPast ? 'bg-blue-600' : 'bg-slate-200'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============================================
// STEP: PLAN DETAILS
// ============================================

function PlanStep({
  checkoutLink,
  selectedDeposit,
  email,
  onDepositChange,
  onEmailChange,
  onContinue,
}: {
  checkoutLink: CheckoutLink;
  selectedDeposit: number;
  email: string;
  onDepositChange: (v: number) => void;
  onEmailChange: (v: string) => void;
  onContinue: () => void;
}) {
  const depositOptions = [
    { label: `Minimum (${checkoutLink.plan.minimumDepositSpl} SPL)`, value: checkoutLink.plan.minimumDepositSpl },
    { label: `Recommended (${checkoutLink.suggestedDepositSpl} SPL)`, value: checkoutLink.suggestedDepositSpl },
    { label: `Premium (${checkoutLink.suggestedDepositSpl * 2} SPL)`, value: checkoutLink.suggestedDepositSpl * 2 },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between mb-2">
          <Badge variant="success">Active Plan</Badge>
        </div>
        <CardTitle className="text-2xl">{checkoutLink.plan.name}</CardTitle>
        <CardDescription>{checkoutLink.plan.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Merchant Info */}
        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
            <span className="text-blue-600 font-semibold">{checkoutLink.merchant.name[0]}</span>
          </div>
          <div>
            <p className="font-medium text-sm">{checkoutLink.merchant.name}</p>
            <p className="text-xs text-slate-500">Operator: {checkoutLink.merchant.operatorPartyId}</p>
          </div>
        </div>

        {/* Plan Terms */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Subscription Terms</h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Monthly Fee</span>
              <span className="font-semibold">{checkoutLink.plan.monthlyFeeSpl} SPL</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Billing Period</span>
              <span className="font-semibold">{checkoutLink.plan.billingPeriodDays} days</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Grace Period</span>
              <span className="font-semibold">{checkoutLink.plan.gracePeriodDays} days</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Retry Attempts</span>
              <span className="font-semibold">{checkoutLink.plan.maxRetryAttempts}</span>
            </div>
          </div>
        </div>

        {/* Deposit Selection */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Initial Deposit</h3>
          <p className="text-xs text-slate-500">
            Deposit SPL tokens to fund your subscription. More deposit = fewer top-ups needed.
          </p>
          <div className="space-y-2">
            {depositOptions.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                  selectedDeposit === opt.value
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="deposit"
                    value={opt.value}
                    checked={selectedDeposit === opt.value}
                    onChange={() => onDepositChange(opt.value)}
                    className="sr-only"
                  />
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    selectedDeposit === opt.value ? 'border-blue-500' : 'border-slate-300'
                  }`}>
                    {selectedDeposit === opt.value && <div className="w-2 h-2 rounded-full bg-blue-500" />}
                  </div>
                  <span className="text-sm font-medium">{opt.label}</span>
                </div>
              </label>
            ))}
            <Input
              type="number"
              label="Custom amount (SPL)"
              value={selectedDeposit}
              onChange={(e) => onDepositChange(Math.max(0, Number(e.target.value)))}
              min={checkoutLink.plan.minimumDepositSpl}
              step={1}
            />
          </div>
        </div>

        {/* Email (optional) */}
        <div className="space-y-2">
          <Input
            label="Email (optional — for notifications)"
            type="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="subscriber@example.com"
          />
        </div>

        {/* Total */}
        <div className="flex justify-between items-center p-4 bg-blue-50 rounded-lg border border-blue-100">
          <span className="font-semibold text-blue-900">Total to Pay Now</span>
          <span className="text-2xl font-bold text-blue-600">{selectedDeposit} SPL</span>
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-3">
        <Button size="lg" className="w-full" onClick={onContinue}>
          Continue to Wallet
        </Button>
        <p className="text-xs text-center text-slate-400">
          By continuing, you agree to the Commercial Agreement terms.
          Payment will be automatically collected each billing period.
        </p>
      </CardFooter>
    </Card>
  );
}

// ============================================
// STEP: WALLET CONNECT
// ============================================

function WalletStep({
  isConnecting,
  onConnect,
  onBack,
}: {
  isConnecting: boolean;
  onConnect: () => void;
  onBack: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect Your Wallet</CardTitle>
        <CardDescription>
          Connect your Loop Wallet to sign the subscription agreement.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Wallet Info */}
        <div className="text-center py-6">
          <div className={`w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center ${
            isConnecting ? 'bg-blue-100 animate-pulse' : 'bg-slate-100'
          }`}>
            <svg className={`w-10 h-10 ${isConnecting ? 'text-blue-600' : 'text-slate-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          {isConnecting ? (
            <div className="space-y-2">
              <p className="font-medium text-blue-600 animate-pulse">Connecting to Loop Wallet...</p>
              <p className="text-sm text-slate-500">Check your Loop Wallet app to approve the connection</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-medium">Loop Wallet Required</p>
              <p className="text-sm text-slate-500">
                Scan the QR code with your Loop Wallet app to connect.
                Your wallet holds your SPL tokens and signs transactions.
              </p>
            </div>
          )}
        </div>

        {/* Features */}
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 text-slate-600">
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span>Secure, non-custodial wallet connection</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span>Sign the Commercial Agreement on-chain</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span>Initial deposit auto-transferred to subscription</span>
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-3">
        <Button
          size="lg"
          className="w-full"
          onClick={onConnect}
          disabled={isConnecting}
        >
          {isConnecting ? 'Connecting...' : 'Connect Loop Wallet'}
        </Button>
        <Button variant="ghost" className="w-full" onClick={onBack}>
          Back to Plan
        </Button>
      </CardFooter>
    </Card>
  );
}

// ============================================
// STEP: SUMMARY
// ============================================

function SummaryStep({
  checkoutLink,
  selectedDeposit,
  session,
  holdings,
  onAccept,
  onBack,
  onDisconnect,
}: {
  checkoutLink: CheckoutLink;
  selectedDeposit: number;
  session: { partyId: string; sessionId: string };
  holdings: { symbol: string; amount: number }[];
  onAccept: () => void;
  onBack: () => void;
  onDisconnect: () => void;
}) {
  const splBalance = holdings.find((h) => h.symbol === 'SPL')?.amount ?? 0;
  const sufficient = splBalance >= selectedDeposit;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review & Accept</CardTitle>
        <CardDescription>
          Confirm your subscription details before signing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Wallet Summary */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Connected Wallet</h3>
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="font-mono text-sm">{session.partyId.slice(0, 16)}...</p>
                <p className="text-xs text-slate-500">Session: {session.sessionId.slice(0, 12)}...</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onDisconnect}>Disconnect</Button>
          </div>
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <span className="text-sm text-slate-600">Available Balance</span>
            <span className="font-semibold">{splBalance} SPL</span>
          </div>
        </div>

        {/* Subscription Summary */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Subscription</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Plan</span>
              <span className="font-medium">{checkoutLink.plan.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Merchant</span>
              <span className="font-medium">{checkoutLink.merchant.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Monthly Fee</span>
              <span className="font-medium">{checkoutLink.plan.monthlyFeeSpl} SPL</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Initial Deposit</span>
              <span className="font-medium">{selectedDeposit} SPL</span>
            </div>
          </div>
        </div>

        {/* Balance Warning */}
        {!sufficient && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 text-amber-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div>
                <p className="font-medium text-amber-800 text-sm">Insufficient Balance</p>
                <p className="text-xs text-amber-700 mt-1">
                  You need {selectedDeposit} SPL but have {splBalance} SPL.
                  Please top up your wallet before continuing.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Terms */}
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
          <p className="text-xs text-slate-600">
            By accepting, you authorize the merchant to bill your wallet {checkoutLink.plan.monthlyFeeSpl} SPL
            every {checkoutLink.plan.billingPeriodDays} days. You can cancel anytime before the next billing period.
            Failed payments after {checkoutLink.plan.gracePeriodDays} days grace period will result in service suspension.
          </p>
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-3">
        <Button
          size="lg"
          className="w-full"
          onClick={onAccept}
          disabled={!sufficient}
        >
          Sign & Subscribe
        </Button>
        <Button variant="ghost" className="w-full" onClick={onBack}>
          Back
        </Button>
      </CardFooter>
    </Card>
  );
}

// ============================================
// STEP: PROCESSING
// ============================================

function ProcessingStep({ txHash }: { txHash: string | null }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((p) => {
        if (p >= 90) return p;
        return p + Math.random() * 15;
      });
    }, 500);
    return () => clearInterval(interval);
  }, []);

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-center py-8 space-y-6">
          {/* Spinner */}
          <div className="relative w-20 h-20 mx-auto">
            <div className="absolute inset-0 rounded-full border-4 border-slate-200" />
            <div
              className="absolute inset-0 rounded-full border-4 border-blue-600 border-t-transparent"
              style={{ transform: `rotate(${progress * 3.6}deg)`, transition: 'transform 0.5s ease-out' }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-sm font-semibold text-blue-600">{Math.round(progress)}%</span>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold">Processing Your Subscription</h2>
            <div className="space-y-1 text-sm text-slate-500">
              <p className={progress > 10 ? 'text-green-600' : ''}>
                {progress > 10 ? '✓' : '○'} Connecting to ledger
              </p>
              <p className={progress > 40 ? 'text-green-600' : ''}>
                {progress > 40 ? '✓' : '○'} Signing Commercial Agreement
              </p>
              <p className={progress > 70 ? 'text-green-600' : ''}>
                {progress > 70 ? '✓' : '○'} Transferring deposit
              </p>
              <p className={progress > 90 ? 'text-green-600' : ''}>
                {progress > 90 ? '✓' : '○'} Confirming subscription
              </p>
            </div>
          </div>

          {txHash && (
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">Transaction Hash</p>
              <p className="font-mono text-xs text-slate-700 break-all">{txHash}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================
// STEP: SUCCESS
// ============================================

function SuccessStep({
  subscriptionId,
  checkoutSlug,
  planName,
}: {
  subscriptionId: string;
  checkoutSlug: string;
  planName: string;
}) {
  return (
    <Card className="border-green-200 bg-green-50">
      <CardContent className="pt-6">
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h2 className="text-xl font-bold text-green-800">Subscription Active!</h2>
            <p className="text-sm text-green-700 mt-1">
              Welcome to {planName}. Your subscription is now active.
            </p>
          </div>
          <div className="p-4 bg-white rounded-lg border border-green-200 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Subscription ID</span>
              <span className="font-mono text-xs">{subscriptionId.slice(0, 16)}...</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <Badge variant="success">Active</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <Link href={`/checkout/${checkoutSlug}/status?sid=${subscriptionId}`} className="block">
              <Button size="lg" className="w-full">View Subscription Status</Button>
            </Link>
            <Link href="/" className="block">
              <Button variant="ghost" className="w-full">Back to Home</Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================
// STEP: ERROR
// ============================================

function ErrorStep({
  message,
  onRetry,
  onBack,
  canRetry,
}: {
  message: string;
  onRetry: () => void;
  onBack: () => void;
  canRetry: boolean;
}) {
  return (
    <Card className="border-red-200 bg-red-50">
      <CardContent className="pt-6">
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-red-800">Transaction Failed</h2>
            <p className="text-sm text-red-700 mt-2">{message}</p>
          </div>
          <div className="p-4 bg-white rounded-lg border border-red-200 text-left text-sm space-y-2">
            <p className="font-medium text-slate-700">What you can do:</p>
            <ul className="space-y-1 text-slate-600">
              <li>• Check your wallet balance</li>
              <li>• Ensure your wallet is still connected</li>
              <li>• Try again in a few moments</li>
              <li>• Contact support if the problem persists</li>
            </ul>
          </div>
          <div className="space-y-2">
            {canRetry && (
              <Button size="lg" className="w-full" onClick={onRetry}>
                Try Again
              </Button>
            )}
            <Button variant="ghost" className="w-full" onClick={onBack}>
              Start Over
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================
// SKELETON
// ============================================

function CheckoutSkeleton() {
  return (
    <CheckoutLayout>
      <div className="max-w-lg mx-auto space-y-6">
        <div className="flex items-center justify-center gap-2 mb-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-slate-200 animate-pulse" />
              <div className="w-16 h-4 bg-slate-200 rounded animate-pulse hidden sm:block" />
              {i < 4 && <div className="w-8 h-0.5 bg-slate-200" />}
            </div>
          ))}
        </div>
        <Card>
          <CardHeader>
            <div className="h-8 w-48 bg-slate-200 rounded animate-pulse mb-2" />
            <div className="h-4 w-64 bg-slate-200 rounded animate-pulse" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-24 bg-slate-100 rounded animate-pulse" />
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-8 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </CheckoutLayout>
  );
}
