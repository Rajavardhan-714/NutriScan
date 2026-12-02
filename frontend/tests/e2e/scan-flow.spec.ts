import { test, expect } from '@playwright/test';

test.describe('Label scan SSE flow', () => {
  test('uploads a label image and renders mocked SSE score + ingredients', async ({ page }) => {
    await page.route('**/health', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' })
    );

    await page.route('**/api/scans', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ scan_id: 'scan-e2e-001', status: 'pending' }),
        });
      }
      return route.continue();
    });

    const sseBody = [
      'event: ocr_extracted',
      `data: ${JSON.stringify({ raw_text: 'sugar, palm oil', extracted_count: 2 })}`,
      '',
      'event: ingredients_parsed',
      `data: ${JSON.stringify({
        items: [
          {
            raw_name: 'sugar',
            canonical_name: 'sugar',
            tier: 'Moderate',
            tier_applied: 'Moderate',
            penalty: 8,
            animal_derived: false,
            sugar_related: true,
            flags: [],
          },
          {
            raw_name: 'palm oil',
            canonical_name: 'palm oil',
            tier: 'Low',
            tier_applied: 'Low',
            penalty: 2,
            animal_derived: false,
            sugar_related: false,
            flags: [],
          },
        ],
      })}`,
      '',
      'event: score_computed',
      `data: ${JSON.stringify({
        score: 90,
        penalty_total: 10,
        cap_applied: false,
        allergen_alerts: [],
        incomplete_analysis: false,
        scoring_version: 'v2',
        score_min: 90,
        score_max: 90,
        items: [
          {
            raw_name: 'sugar',
            canonical_name: 'sugar',
            tier: 'Moderate',
            tier_applied: 'Moderate',
            penalty: 8,
            animal_derived: false,
            sugar_related: true,
            flags: [],
          },
          {
            raw_name: 'palm oil',
            canonical_name: 'palm oil',
            tier: 'Low',
            tier_applied: 'Low',
            penalty: 2,
            animal_derived: false,
            sugar_related: false,
            flags: [],
          },
        ],
      })}`,
      '',
      'event: completed',
      `data: ${JSON.stringify({ status: 'completed' })}`,
      '',
    ].join('\n');

    await page.route('**/api/scans/scan-e2e-001/stream', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody,
      })
    );

    await page.goto('/');
    const fileInput = page.locator('input[type="file"][accept="image/jpeg,image/png,image/jpg"]');
    await fileInput.setInputFiles({
      name: 'label.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      ),
    });

    await expect(page.getByText('90', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('sugar', { exact: true })).toBeVisible();
    await expect(page.getByText('palm oil', { exact: true })).toBeVisible();
  });
});
