import { test, expect } from '@playwright/test';

test.describe('Scoring v2 preview states', () => {
  test('renders v2 range, allergen gate, not vegan, and unchanged v1 in dev', async ({ page }) => {
    await page.goto('/dev-preview?state=results_scoring_v2');
    await expect(page.getByText('Scoring v2 States')).toBeVisible();

    await expect(
      page.getByText(/Could be as low as 30 if \d+ unreviewed or unknown ingredient\(s\) turn out to be High\./)
    ).toBeVisible();

    await expect(page.getByText('Not for your profile', { exact: true })).toBeVisible();
    await expect(page.getByText('Not vegan', { exact: true })).toBeVisible();
    await expect(page.getByText('Capped at 40', { exact: true }).first()).toBeVisible();
  });
});
