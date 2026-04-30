import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // ============================================
  // MERCHANT
  // ============================================
  console.log('Creating merchant...');

  const merchant = await prisma.merchant.upsert({
    where: { partyId: 'operator_party' },
    update: {},
    create: {
      id: 'mch_merchant_001',
      name: 'Demo Merchant',
      partyId: 'operator_party',
      email: 'demo@merchant.example',
      status: 'ACTIVE',
    },
  });

  console.log(`  Merchant: ${merchant.id}`);

  // ============================================
  // MERCHANT WALLET
  // ============================================
  const merchantWallet = await prisma.merchantWallet.upsert({
    where: { merchantId: merchant.id },
    update: {},
    create: {
      id: 'mwlt_wallet_001',
      merchantId: merchant.id,
      contractId: 'cid:merchant:wallet:001',
      partyId: 'operator_party',
      balanceSpl: 0,
      ledgerNetwork: 'DEVNET',
      idempotencyKey: 'mch_wallet_idem_001',
    },
  });

  console.log(`  Merchant Wallet: ${merchantWallet.id}`);

  // ============================================
  // SUBSCRIPTION PLANS
  // ============================================
  console.log('Creating subscription plans...');

  const plans = [
    {
      id: 'pln_basic_001',
      name: 'Basic Plan',
      description: 'Perfect for getting started',
      slug: 'basic',
      monthlyFeeSpl: 10,
      minimumDepositSpl: 50,
      billingPeriodDays: 30,
      gracePeriodDays: 7,
      maxRetryAttempts: 3,
      status: 'ACTIVE' as const,
    },
    {
      id: 'pln_pro_001',
      name: 'Pro Plan',
      description: 'For power users with advanced needs',
      slug: 'pro',
      monthlyFeeSpl: 25,
      minimumDepositSpl: 100,
      billingPeriodDays: 30,
      gracePeriodDays: 7,
      maxRetryAttempts: 3,
      status: 'ACTIVE' as const,
    },
    {
      id: 'pln_enterprise_001',
      name: 'Enterprise Plan',
      description: 'For organizations requiring custom billing',
      slug: 'enterprise',
      monthlyFeeSpl: 100,
      minimumDepositSpl: 500,
      billingPeriodDays: 30,
      gracePeriodDays: 14,
      maxRetryAttempts: 5,
      status: 'ACTIVE' as const,
    },
  ];

  for (const planData of plans) {
    const plan = await prisma.subscriptionPlan.upsert({
      where: { id: planData.id },
      update: {},
      create: {
        ...planData,
        merchantId: merchant.id,
        idempotencyKey: `pln_idem_${planData.slug}`,
      },
    });
    console.log(`  Plan: ${plan.name} (${plan.id})`);
  }

  // ============================================
  // CHECKOUT LINKS
  // ============================================
  console.log('Creating checkout links...');

  const basicPlan = await prisma.subscriptionPlan.findUniqueOrThrow({
    where: { id: 'pln_basic_001' },
  });

  const proPlan = await prisma.subscriptionPlan.findUniqueOrThrow({
    where: { id: 'pln_pro_001' },
  });

  const checkoutLinks = [
    {
      id: 'cl_basic_001',
      planId: basicPlan.id,
      slug: 'subscribe-basic',
      description: 'Subscribe to Basic Plan',
      isActive: true,
      visitCount: 47,
      subscriptionCount: 12,
    },
    {
      id: 'cl_pro_001',
      planId: proPlan.id,
      slug: 'subscribe-pro',
      description: 'Subscribe to Pro Plan',
      isActive: true,
      visitCount: 23,
      subscriptionCount: 5,
    },
  ];

  for (const linkData of checkoutLinks) {
    const link = await prisma.checkoutLink.upsert({
      where: { id: linkData.id },
      update: {},
      create: {
        ...linkData,
        merchantId: merchant.id,
        idempotencyKey: `cl_idem_${linkData.slug}`,
      },
    });
    console.log(`  Checkout Link: ${link.slug} (${link.id})`);
  }

  // ============================================
  // SUBSCRIBERS
  // ============================================
  console.log('Creating subscribers...');

  const subscribers = [
    {
      id: 'sub_alice_001',
      partyId: 'alice_party',
      email: 'alice@example.com',
      status: 'ACTIVE' as const,
    },
    {
      id: 'sub_bob_001',
      partyId: 'bob_party',
      email: 'bob@example.com',
      status: 'ACTIVE' as const,
    },
    {
      id: 'sub_charlie_001',
      partyId: 'charlie_party',
      email: 'charlie@example.com',
      status: 'SUSPENDED' as const,
    },
  ];

  for (const subData of subscribers) {
    const subscriber = await prisma.subscriber.upsert({
      where: { partyId: subData.partyId },
      update: {},
      create: {
        ...subData,
        idempotencyKey: `sub_idem_${subData.partyId}`,
      },
    });

    // Create subscriber wallet
    await prisma.subscriberWallet.upsert({
      where: { subscriberId: subscriber.id },
      update: {},
      create: {
        id: `swlt_${subscriber.id.split('_')[1]}`,
        subscriberId: subscriber.id,
        contractId: `cid:subscriber:wallet:${subscriber.id.split('_')[1]}`,
        partyId: subData.partyId,
        balanceSpl: subData.status === 'ACTIVE' ? 75 : 15,
        ledgerNetwork: 'DEVNET',
        autoTopupEnabled: subData.status === 'ACTIVE',
        autoTopupThresholdSpl: 20,
        autoTopupAmountSpl: 50,
        idempotencyKey: `swlt_idem_${subscriber.id.split('_')[1]}`,
      },
    });

    console.log(`  Subscriber: ${subscriber.partyId} (${subscriber.id})`);
  }

  // ============================================
  // SUBSCRIPTION AGREEMENTS
  // ============================================
  console.log('Creating subscription agreements...');

  const alice = await prisma.subscriber.findUniqueOrThrow({
    where: { id: 'sub_alice_001' },
  });

  const bob = await prisma.subscriber.findUniqueOrThrow({
    where: { id: 'sub_bob_001' },
  });

  const now = new Date();
  const oneMonthFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const agreements = [
    {
      id: 'agr_alice_basic_001',
      subscriberId: alice.id,
      planId: basicPlan.id,
      checkoutLinkId: 'cl_basic_001',
      status: 'ACTIVE' as const,
      ledgerContractId: 'cid:commercial:agreement:alice:001',
      ledgerOfferContractId: 'cid:commercial:offer:alice:001',
      startedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000), // 15 days ago
      currentPeriodStart: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
      currentPeriodEnd: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
      nextBillingAt: oneMonthFromNow,
      lastBilledAt: null,
      balanceSpl: 75,
      totalBilledSpl: 0,
    },
    {
      id: 'agr_bob_pro_001',
      subscriberId: bob.id,
      planId: proPlan.id,
      checkoutLinkId: 'cl_pro_001',
      status: 'ACTIVE' as const,
      ledgerContractId: 'cid:commercial:agreement:bob:001',
      ledgerOfferContractId: 'cid:commercial:offer:bob:001',
      startedAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000), // 20 days ago
      currentPeriodStart: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
      currentPeriodEnd: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000),
      nextBillingAt: oneMonthFromNow,
      lastBilledAt: null,
      balanceSpl: 100,
      totalBilledSpl: 0,
    },
  ];

  for (const agrData of agreements) {
    const agreement = await prisma.subscriptionAgreement.upsert({
      where: { id: agrData.id },
      update: {},
      create: {
        ...agrData,
        merchantId: merchant.id,
        ledgerPackageName: 'utility-commercial',
        ledgerTemplateName: 'CommercialAgreement',
        idempotencyKey: `agr_idem_${agrData.id}`,
      },
    });
    console.log(`  Agreement: ${agreement.id} (status: ${agreement.status})`);
  }

  // ============================================
  // BILLING CYCLES AND ATTEMPTS
  // ============================================
  console.log('Creating billing cycles and attempts...');

  const aliceAgreement = await prisma.subscriptionAgreement.findUniqueOrThrow({
    where: { id: 'agr_alice_basic_001' },
  });

  // Alice's billing cycle (upcoming)
  const aliceCycle = await prisma.billingCycle.upsert({
    where: { idempotencyKey: `bc_idem_${aliceAgreement.id}_${aliceAgreement.currentPeriodStart.toISOString()}` },
    update: {},
    create: {
      id: 'bc_alice_001',
      agreementId: aliceAgreement.id,
      periodStart: aliceAgreement.currentPeriodStart!,
      periodEnd: aliceAgreement.currentPeriodEnd!,
      scheduledAt: aliceAgreement.currentPeriodEnd!,
      amountSpl: 10,
      attemptCount: 0,
      isClosed: false,
      idempotencyKey: `bc_idem_${aliceAgreement.id}_${aliceAgreement.currentPeriodStart.toISOString()}`,
    },
  });

  // Bob's billing cycle with attempts (past, settled)
  const bobAgreement = await prisma.subscriptionAgreement.findUniqueOrThrow({
    where: { id: 'agr_bob_pro_001' },
  });

  const bobPastPeriodStart = new Date(now.getTime() - 50 * 24 * 60 * 60 * 1000);
  const bobPastPeriodEnd = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000);

  const bobCycleSettled = await prisma.billingCycle.upsert({
    where: { idempotencyKey: `bc_idem_${bobAgreement.id}_${bobPastPeriodStart.toISOString()}` },
    update: {},
    create: {
      id: 'bc_bob_settled_001',
      agreementId: bobAgreement.id,
      periodStart: bobPastPeriodStart,
      periodEnd: bobPastPeriodEnd,
      scheduledAt: bobPastPeriodEnd,
      amountSpl: 25,
      attemptCount: 1,
      billedAmountSpl: 25,
      isClosed: true,
      idempotencyKey: `bc_idem_${bobAgreement.id}_${bobPastPeriodStart.toISOString()}`,
    },
  });

  // Billing attempt for Bob's settled cycle
  await prisma.billingAttempt.upsert({
    where: { idempotencyKey: `ba_idem_${bobCycleSettled.id}_1` },
    update: {},
    create: {
      id: 'ba_bob_001',
      cycleId: bobCycleSettled.id,
      attemptNumber: 1,
      status: 'SETTLED',
      amountSpl: 25,
      ledgerInvoiceContractId: 'cid:commercial:invoice:bob:001',
      ledgerSettlementContractId: 'cid:commercial:settlement:bob:001',
      ledgerTxHash: 'tx_hash_bob_billing_001',
      processedAt: bobPastPeriodEnd,
      idempotencyKey: `ba_idem_${bobCycleSettled.id}_1`,
    },
  });

  console.log(`  Billing Cycle: ${aliceCycle.id} (pending)`);
  console.log(`  Billing Cycle: ${bobCycleSettled.id} (settled)`);

  // ============================================
  // AUDIT LOGS
  // ============================================
  console.log('Creating audit logs...');

  const auditEntries = [
    {
      action: 'PLAN_CREATED' as const,
      entityType: 'SubscriptionPlan',
      entityId: 'pln_basic_001',
    },
    {
      action: 'PLAN_CREATED' as const,
      entityType: 'SubscriptionPlan',
      entityId: 'pln_pro_001',
    },
    {
      action: 'CHECKOUT_LINK_CREATED' as const,
      entityType: 'CheckoutLink',
      entityId: 'cl_basic_001',
    },
    {
      action: 'SUBSCRIPTION_CREATED' as const,
      entityType: 'SubscriptionAgreement',
      entityId: 'agr_alice_basic_001',
    },
    {
      action: 'SUBSCRIPTION_CREATED' as const,
      entityType: 'SubscriptionAgreement',
      entityId: 'agr_bob_pro_001',
    },
    {
      action: 'BILLING_TRIGGERED' as const,
      entityType: 'BillingAttempt',
      entityId: 'ba_bob_001',
    },
  ];

  for (let i = 0; i < auditEntries.length; i++) {
    const entry = auditEntries[i];
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        idempotencyKey: `audit_idem_${i}_${Date.now()}`,
      },
    });
  }

  console.log(`  Created ${auditEntries.length} audit log entries`);

  // ============================================
  // LEDGER EVENTS (sample)
  // ============================================
  console.log('Creating ledger events...');

  const ledgerEvents = [
    {
      eventId: 'evt_offer_alice_001',
      txHash: 'tx_hash_offer_alice',
      contractId: 'cid:commercial:offer:alice:001',
      templateName: 'CommercialAgreementOffer',
      packageName: 'utility-commercial',
      eventType: 'CONTRACT_CREATED' as const,
      partyId: alice.partyId,
      payload: { feeAmount: 10, billingPeriodDays: 30 },
    },
    {
      eventId: 'evt_agreement_alice_001',
      txHash: 'tx_hash_agreement_alice',
      contractId: 'cid:commercial:agreement:alice:001',
      templateName: 'CommercialAgreement',
      packageName: 'utility-commercial',
      eventType: 'CONTRACT_CREATED' as const,
      partyId: alice.partyId,
      payload: { status: 'active', feeAmount: 10 },
    },
  ];

  for (const evt of ledgerEvents) {
    await prisma.ledgerEvent.upsert({
      where: { eventId: evt.eventId },
      update: {},
      create: {
        id: `le_${evt.eventId}`,
        ...evt,
        isProcessed: true,
        processedAt: new Date(),
        idempotencyKey: `le_idem_${evt.eventId}`,
      },
    });
  }

  console.log(`  Created ${ledgerEvents.length} ledger events`);

  console.log('\n✅ Seed completed successfully!');
  console.log('\nSummary:');
  console.log(`  - Merchant: ${merchant.id}`);
  console.log(`  - Plans: ${plans.length}`);
  console.log(`  - Checkout Links: ${checkoutLinks.length}`);
  console.log(`  - Subscribers: ${subscribers.length}`);
  console.log(`  - Agreements: ${agreements.length}`);
  console.log(`  - Billing Cycles: 2`);
  console.log(`  - Audit Logs: ${auditEntries.length}`);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
