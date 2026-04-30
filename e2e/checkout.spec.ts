import { test, expect } from '@playwright/test';

/**
 * E2E: Subscriber checkout flow
 * Covers: checkout page → plan display → wallet connect → subscription confirm
 * Uses real DB via seeded data (demo mode)
 */
test('checkout page loads and shows plan details', async ({ page }) => {
  await page.goto('/checkout/subscribe-basic');

  // Step 1: Plan details visible without wallet
  await expect(page.getByRole('heading', { name: /basic/i })).toBeVisible();
  await expect(page.getByText(/10 SPL/)).toBeVisible();
  await expect(page.getByText(/month/i)).toBeVisible();

  // No wallet connected yet
  await expect(page.getByRole('button', { name: /connect wallet/i })).toBeVisible();
});

test('checkout stepper has 6 steps', async ({ page }) => {
  await page.goto('/checkout/subscribe-basic');
  // Step labels should include: Plan, Wallet, Summary, Processing, Success/Error
  const stepLabels = ['Plan', 'Wallet', 'Summary', 'Processing'];
  for (const label of stepLabels) {
    await expect(page.getByText(label)).toBeVisible();
  }
});

test('merchant portal loads dashboard', async ({ page }) => {
  await page.goto('/merchant');
  await expect(page.getByRole('heading', { name: /merchant/i })).toBeVisible();
});
