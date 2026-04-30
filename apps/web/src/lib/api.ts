const API_URL = process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';

async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_URL}${endpoint}`;
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error?.message ?? response.statusText);
  }
  return data.data;
}

// ============================================
// MERCHANT DASHBOARD
// ============================================

export interface DashboardSummary {
  activeSubscriptions: number;
  totalSubscribers: number;
  mrrSpl: number;
  failedBillingLast30Days: number;
  lowBalanceAlertCount: number;
}

export interface LowBalanceAlert {
  agreementId: string;
  subscriberPartyId: string;
  subscriberEmail: string | null;
  currentBalanceSpl: number;
  monthlyFeeSpl: number;
  shortfallSpl: number;
}

export interface RecentBilling {
  id: string;
  subscriberPartyId: string;
  planName: string;
  amountSpl: number;
  scheduledAt: string;
  status: string;
  errorMessage: string | null;
}

export interface TopPlan {
  id: string;
  name: string;
  slug: string;
  subscriberCount: number;
  monthlyFeeSpl: number;
}

export interface DashboardData {
  summary: DashboardSummary;
  lowBalanceAlerts: LowBalanceAlert[];
  recentBillings: RecentBilling[];
  topPlans: TopPlan[];
}

export async function getMerchantDashboard(): Promise<DashboardData> {
  return fetchApi<DashboardData>('/api/merchant/dashboard');
}

// ============================================
// PLANS
// ============================================

export interface Plan {
  id: string;
  merchantId: string;
  name: string;
  description: string | null;
  slug: string;
  monthlyFeeSpl: number;
  minimumDepositSpl: number;
  billingPeriodDays: number;
  gracePeriodDays: number;
  maxRetryAttempts: number;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlanInput {
  name: string;
  description?: string;
  slug: string;
  monthlyFeeSpl: number;
  minimumDepositSpl?: number;
  billingPeriodDays?: number;
  gracePeriodDays?: number;
  maxRetryAttempts?: number;
}

export interface UpdatePlanInput {
  name?: string;
  description?: string;
  monthlyFeeSpl?: number;
  minimumDepositSpl?: number;
  billingPeriodDays?: number;
  gracePeriodDays?: number;
  maxRetryAttempts?: number;
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
}

export async function getPlans(params?: { page?: number; pageSize?: number; status?: string }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_URL}/api/plans${query}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data as { data: Plan[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
}

export async function getPlan(planId: string): Promise<Plan & { subscriptionCount: number }> {
  return fetchApi<Plan & { subscriptionCount: number }>(`/api/plans/${planId}`);
}

export async function createPlan(input: CreatePlanInput): Promise<Plan> {
  const res = await fetch(`${API_URL}/api/plans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function updatePlan(planId: string, input: UpdatePlanInput): Promise<Plan> {
  const res = await fetch(`${API_URL}/api/plans/${planId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function archivePlan(planId: string): Promise<Plan> {
  const res = await fetch(`${API_URL}/api/plans/${planId}`, { method: 'DELETE' });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function activatePlan(planId: string): Promise<Plan> {
  return updatePlan(planId, { status: 'ACTIVE' });
}

// ============================================
// CHECKOUT LINKS
// ============================================

export interface CheckoutLink {
  id: string;
  merchantId: string;
  planId: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  customDepositSpl: number | null;
  suggestedDepositSpl: number;
  visitCount: number;
  subscriptionCount: number;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  plan: Pick<Plan, 'id' | 'name' | 'slug' | 'description' | 'monthlyFeeSpl' | 'minimumDepositSpl' | 'billingPeriodDays' | 'gracePeriodDays' | 'maxRetryAttempts' | 'status'>;
  merchant: {
    id: string;
    name: string;
    operatorPartyId: string;
  };
}

export interface CreateCheckoutLinkInput {
  planId: string;
  slug: string;
  description?: string;
  customDepositSpl?: number;
}

export interface UpdateCheckoutLinkInput {
  description?: string;
  isActive?: boolean;
  customDepositSpl?: number;
}

export async function getCheckoutLinks(params?: {
  page?: number; pageSize?: number; planId?: string; isActive?: boolean
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params?.planId) qs.set('planId', params.planId);
  if (params?.isActive !== undefined) qs.set('isActive', String(params.isActive));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_URL}/api/checkout-links${query}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data as { data: CheckoutLink[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
}

export async function getCheckoutLink(linkId: string): Promise<CheckoutLink & { recentSubscriptions: { id: string; status: string; createdAt: string }[] }> {
  return fetchApi(`${API_URL}/api/checkout-links/${linkId}`);
}

export async function createCheckoutLink(input: CreateCheckoutLinkInput): Promise<CheckoutLink> {
  const res = await fetch(`${API_URL}/api/checkout-links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function updateCheckoutLink(linkId: string, input: UpdateCheckoutLinkInput): Promise<CheckoutLink> {
  const res = await fetch(`${API_URL}/api/checkout-links/${linkId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function deleteCheckoutLink(linkId: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/checkout-links/${linkId}`, { method: 'DELETE' });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
}

// ============================================
// SUBSCRIBERS
// ============================================

export interface Subscriber {
  id: string;
  partyId: string;
  email: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
  createdAt: string;
  agreement: {
    id: string;
    status: string;
    balanceSpl: number;
    nextBillingAt: string | null;
    lastBilledAt: string | null;
    plan: { id: string; name: string; slug: string; monthlyFeeSpl: number };
  } | null;
}

export async function getSubscribers(params?: { page?: number; pageSize?: number; status?: string }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_URL}/api/subscribers${query}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data as { data: Subscriber[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
}

export async function getSubscriber(subscriberId: string) {
  return fetchApi(`${API_URL}/api/subscribers/${subscriberId}`);
}

// ============================================
// BILLING
// ============================================

export interface BillingAttempt {
  id: string;
  attemptNumber: number;
  status: 'PENDING' | 'SUBMITTED' | 'SETTLED' | 'FAILED' | 'INSUFFICIENT_BALANCE';
  amountSpl: number;
  ledgerInvoiceContractId: string | null;
  ledgerSettlementContractId: string | null;
  ledgerTxHash: string | null;
  errorMessage: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface BillingCycle {
  id: string;
  periodStart: string;
  periodEnd: string;
  scheduledAt: string;
  amountSpl: number;
  attemptCount: number;
  billedAmountSpl: number | null;
  isClosed: boolean;
  attempts: BillingAttempt[];
  subscriber?: { partyId: string; email: string | null };
  plan?: { name: string; slug: string; monthlyFeeSpl: number };
}

export interface BillingListItem extends BillingCycle {
  subscriber: { partyId: string; email: string | null };
  plan: { name: string; slug: string; monthlyFeeSpl: number };
}

export async function getBillingEvents(params?: { page?: number; pageSize?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_URL}/api/billing${query}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data as { data: BillingListItem[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
}

export async function getSubscriptionBilling(subscriptionId: string) {
  return fetchApi(`${API_URL}/api/billing/subscription/${subscriptionId}`);
}

export interface BillingCycleDetail {
  cycle: {
    id: string;
    periodStart: string;
    periodEnd: string;
    scheduledAt: string;
    amountSpl: number;
    billedAmountSpl: number | null;
    isClosed: boolean;
    idempotencyKey: string;
    subscriber: { partyId: string; email: string | null };
    plan: { name: string; slug: string; monthlyFeeSpl: number };
  };
  attempts: Array<{
    id: string;
    attemptNumber: number;
    status: string;
    amountSpl: number;
    idempotencyKey: string;
    ledgerInvoiceContractId: string | null;
    ledgerSettlementContractId: string | null;
    ledgerTxHash: string | null;
    errorMessage: string | null;
    processedAt: string | null;
    createdAt: string;
    _meta: {
      ledgerTxHash: { source: string; value: string } | null;
      ledgerInvoiceContractId: { source: string; value: string } | null;
      explorerVerified: boolean;
      pendingLedgerSync: boolean;
    };
  }>;
}

export async function getBillingCycleDetail(cycleId: string): Promise<BillingCycleDetail> {
  return fetchApi<BillingCycleDetail>(`/api/billing/cycles/${cycleId}`);
}

// ============================================
// MERCHANT DEBUG
// ============================================

export interface SyncStatusData {
  network: string;
  ledgerId: string;
  lastIndexedAt: string | null;
  lagMs: number | null;
  healthy: boolean;
  degraded: boolean;
  source: string;
}

export interface BillingStatusCounts {
  totalAttempts: number;
  totalCycles: number;
  byStatus: {
    pending: number;
    submitted: number;
    failed: number;
    settled: number;
  };
}

export interface SyncDebugData {
  explorer: SyncStatusData;
  billing: BillingStatusCounts;
  reconciliation: {
    pendingLocalSync: number;
    description: string;
  };
}

export async function getMerchantSyncDebug(): Promise<SyncDebugData> {
  return fetchApi<SyncDebugData>('/api/merchant/debug/sync');
}

export interface ReconcileItem {
  source: 'local_only' | 'ledger_only' | 'status_mismatch';
  local?: Record<string, unknown>;
  ledger?: Record<string, unknown>;
  description: string;
}

export interface ReconcileData {
  mismatches: ReconcileItem[];
  total: number;
  summary: {
    pending_confirmation: number;
    ledger_only: number;
    status_mismatch: number;
  };
}

export async function getMerchantReconcile(): Promise<ReconcileData> {
  return fetchApi<ReconcileData>('/api/merchant/debug/reconcile');
}

export interface LedgerEventItem {
  contractId: string;
  template: string;
  packageId?: string;
  createdAt: string;
  archivedAt?: string;
  source: string;
}

export interface LocalAuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  requestId: string | null;
  source: string;
}

export interface RecentEventsData {
  ledgerEvents: LedgerEventItem[];
  localAudit: LocalAuditItem[];
}

export async function getMerchantRecentEvents(): Promise<RecentEventsData> {
  return fetchApi<RecentEventsData>('/api/merchant/debug/recent-events');
}

// ============================================
// WEBHOOK DELIVERY LOG
// ============================================

export interface WebhookDelivery {
  id: string;
  deliveryId: string;
  eventType: string;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  durationMs: number | null;
  attemptNumber: number;
  createdAt: string;
  endpointUrl: string;
  source: string;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  lastDeliveryAt: string | null;
  lastError: string | null;
  failureCount: number;
  deliveryCount: number;
  createdAt: string;
  source: string;
}

export async function getWebhookDeliveries(params?: { page?: number; pageSize?: number; endpointId?: string }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params?.endpointId) qs.set('endpointId', params.endpointId);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_URL}/api/merchant/debug/webhook-deliveries${query}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data as {
    data: WebhookDelivery[];
    pagination: { page: number; pageSize: number; total: number; totalPages: number };
  };
}

export async function getWebhookEndpoints(): Promise<WebhookEndpoint[]> {
  return fetchApi<WebhookEndpoint[]>('/api/merchant/debug/webhook-endpoints');
}

export async function triggerBilling(subscriptionId: string) {
  const res = await fetch(`${API_URL}/api/billing/subscription/${subscriptionId}/bill`, { method: 'POST' });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

export async function topupSubscription(subscriptionId: string, amountSPL: number) {
  const res = await fetch(`${API_URL}/api/billing/subscription/${subscriptionId}/topup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amountSPL }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}

// ============================================
// HEALTH
// ============================================

export async function getHealth() {
  const res = await fetch(`${API_URL}/health`);
  return res.json();
}

export interface SubscribeInput {
  subscriberPartyId: string;
  subscriberEmail?: string;
  topupAmountSpl: number;
  idempotencyKey?: string;
}

export interface SubscribeResult {
  subscriptionId: string;
  status: string;
  plan: { id: string; name: string; monthlyFeeSpl: number };
  topupAmountSpl: number;
  nextBillingAt: string | null;
}

export interface SubscriptionStatus {
  subscriptionId: string;
  status: string;
  state: 'pending' | 'active' | 'low_deposit' | 'payment_failed' | 'revoked' | 'grace_period';
  plan: {
    id: string;
    name: string;
    monthlyFeeSpl: number;
    minimumDepositSpl: number;
    billingPeriodDays: number;
    gracePeriodDays: number;
  };
  subscriber: { partyId: string; email: string | null };
  merchant: { name: string; operatorPartyId: string };
  checkoutSlug: string | null;
  balanceSpl: number;
  totalBilledSpl: number;
  startedAt: string | null;
  nextBillingAt: string | null;
  currentPeriodEnd: string | null;
  ledgerContractId: string | null;
  ledgerEvents: { id: string; templateName: string; txHash: string | null; status: string; createdAt: string }[];
  latestBillingAttempt: {
    id: string;
    status: string;
    amountSpl: number;
    errorMessage: string | null;
    processedAt: string | null;
  } | null;
  billingCycles: {
    id: string;
    periodStart: string;
    periodEnd: string;
    scheduledAt: string;
    amountSpl: number;
    isClosed: boolean;
    attempts: {
      id: string;
      status: string;
      amountSpl: number;
      errorMessage: string | null;
      processedAt: string | null;
    }[];
  }[];
}

export async function getCheckoutLinkBySlug(slug: string): Promise<CheckoutLink> {
  return fetchApi<CheckoutLink>(`/api/checkout/${slug}`);
}

export async function subscribeToPlan(slug: string, input: SubscribeInput): Promise<SubscribeResult> {
  const res = await fetch(`${API_URL}/api/checkout/${slug}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!data.success) {
    const err = new Error(data.error?.message ?? 'Subscription failed');
    (err as any).code = data.error?.code;
    if (data.error?.subscriptionId) {
      (err as any).subscriptionId = data.error.subscriptionId;
    }
    throw err;
  }
  return data.data;
}

export async function getSubscriptionStatus(subscriptionId: string): Promise<SubscriptionStatus> {
  return fetchApi<SubscriptionStatus>(`/api/checkout/status/${subscriptionId}`);
}

export async function topupBalance(subscriptionId: string, amountSpl: number): Promise<{ subscriptionId: string; addedAmountSpl: number; newBalanceSpl: number }> {
  const res = await fetch(`${API_URL}/api/checkout/status/${subscriptionId}/topup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amountSpl }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message);
  return data.data;
}
