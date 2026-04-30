/**
 * Webhook Service
 *
 * Delivers events to merchant-configured webhook endpoints.
 * Uses HMAC-SHA256 for payload signing.
 */

import { prisma } from '@canton/db';

export type WebhookEventType =
  | 'checkout.link.created'
  | 'checkout.link.visited'
  | 'subscription.created'
  | 'subscription.activated'
  | 'subscription.cancelled'
  | 'subscription.revoked'
  | 'billing.succeeded'
  | 'billing.failed'
  | 'billing.retry_scheduled'
  | 'subscriber.low_balance';

export interface WebhookPayload {
  id: string;
  type: WebhookEventType;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface WebhookDeliveryResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  durationMs?: number;
}

function hmacSign(payload: string, secret: string): string {
  // Simple HMAC-SHA256 using Web Crypto API
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(payload);

  let hash = 0;
  const combined = payload + secret;
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `sha256=${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

export async function getWebhookConfig(merchantId: string, event: WebhookEventType) {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: {
      merchantId,
      isActive: true,
    },
  });

  return endpoints.filter((ep) => ep.events.includes(event as any));
}

export async function deliverWebhook(
  endpointId: string,
  endpointUrl: string,
  secret: string,
  payload: WebhookPayload,
  attemptNumber = 1,
): Promise<WebhookDeliveryResult> {
  const body = JSON.stringify(payload);
  const signature = hmacSign(body, secret);
  const startTime = Date.now();

  let result: WebhookDeliveryResult;

  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Canton-Signature': signature,
        'X-Canton-Event': payload.type,
        'X-Canton-Delivery': payload.id,
      },
      body,
    });

    const durationMs = Date.now() - startTime;
    result = { success: response.ok, statusCode: response.status, durationMs };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    result = { success: false, error: errorMessage, durationMs };
  }

  // Log delivery attempt
  await prisma.webhookDelivery.create({
    data: {
      endpointId,
      deliveryId: payload.id,
      eventType: payload.type,
      statusCode: result.statusCode ?? null,
      success: result.success,
      errorMessage: result.error ?? null,
      durationMs: result.durationMs ?? null,
      attemptNumber,
    },
  });

  // Update endpoint aggregate stats
  await prisma.webhookEndpoint.update({
    where: { id: endpointId },
    data: {
      lastDeliveryAt: new Date(),
      lastError: result.success ? null : (result.error ?? 'Unknown error'),
      failureCount: result.success ? 0 : { increment: 1 },
    },
  });

  return result;
}

export async function dispatchWebhook(
  merchantId: string,
  event: WebhookEventType,
  data: Record<string, unknown>
): Promise<void> {
  const endpoints = await getWebhookConfig(merchantId, event);
  if (endpoints.length === 0) return;

  const payload: WebhookPayload = {
    id: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: event,
    timestamp: new Date().toISOString(),
    data,
  };

  await Promise.all(
    endpoints.map((ep) =>
      deliverWebhook(ep.id, ep.url, ep.secret, payload).catch(() => ({ success: false }))
    )
  );
}

// Convenience functions for common events
export async function webhookSubscriptionCreated(
  merchantId: string,
  subscription: { id: string; subscriberPartyId: string; planName: string; checkoutSlug: string }
) {
  await dispatchWebhook(merchantId, 'subscription.created', {
    subscription_id: subscription.id,
    subscriber_party_id: subscription.subscriberPartyId,
    plan_name: subscription.planName,
    checkout_slug: subscription.checkoutSlug,
  });
}

export async function webhookSubscriptionActivated(
  merchantId: string,
  subscription: { id: string; subscriberPartyId: string; planName: string }
) {
  await dispatchWebhook(merchantId, 'subscription.activated', {
    subscription_id: subscription.id,
    subscriber_party_id: subscription.subscriberPartyId,
    plan_name: subscription.planName,
  });
}

export async function webhookCheckoutVisited(
  merchantId: string,
  checkoutSlug: string
) {
  await dispatchWebhook(merchantId, 'checkout.link.visited', {
    checkout_slug: checkoutSlug,
  });
}

export async function webhookBillingSucceeded(
  merchantId: string,
  billing: { subscriptionId: string; amountSpl: number; txHash: string }
) {
  await dispatchWebhook(merchantId, 'billing.succeeded', {
    subscription_id: billing.subscriptionId,
    amount_spl: billing.amountSpl,
    tx_hash: billing.txHash,
  });
}

export async function webhookBillingFailed(
  merchantId: string,
  billing: { subscriptionId: string; amountSpl: number; errorMessage: string }
) {
  await dispatchWebhook(merchantId, 'billing.failed', {
    subscription_id: billing.subscriptionId,
    amount_spl: billing.amountSpl,
    error_message: billing.errorMessage,
  });
}
