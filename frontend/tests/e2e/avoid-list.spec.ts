import { test, expect } from '@playwright/test';

test.describe('Personal Avoid List (guest)', () => {
  test('builds an avoid list, persists it locally, sends it to the scan stream, and shows amber flags', async ({
    page,
  }) => {
    let streamUrl = '';
    const corsHeaders = { 'access-control-allow-origin': '*' };

    await page.route('**/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: '{"status":"ok"}',
      })
    );

    await page.route('**/api/scans', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify({ scan_id: 'scan-avoid-001', status: 'pending' }),
        });
      }
      return route.continue();
    });

    const items = [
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
        flags: ['On avoid list'],
      },
      {
        raw_name: 'E621',
        canonical_name: 'monosodium glutamate',
        tier: 'Moderate',
        tier_applied: 'Moderate',
        penalty: 8,
        animal_derived: false,
        sugar_related: false,
        flags: ['On avoid list'],
      },
    ];

    const sseBody = [
      'event: ocr_extracted',
      `data: ${JSON.stringify({ raw_text: 'sugar, palm oil, E621', extracted_count: 3 })}`,
      '',
      'event: ingredients_parsed',
      `data: ${JSON.stringify({ items })}`,
      '',
      'event: score_computed',
      `data: ${JSON.stringify({
        score: 40,
        penalty_total: 18,
        cap_applied: true,
        allergen_alerts: [],
        avoid_matches: ['e621', 'palm oil'],
        incomplete_analysis: false,
        scoring_version: 'v1',
        items,
      })}`,
      '',
      'event: completed',
      `data: ${JSON.stringify({ status: 'completed' })}`,
      '',
    ].join('\n');

    await page.route('**/api/scans/scan-avoid-001/stream*', (route) => {
      streamUrl = route.request().url();
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        headers: corsHeaders,
        body: sseBody,
      });
    });

    await page.goto('/');

    await page.getByRole('button', { name: 'Palm oil', exact: true }).click();
    const avoidInput = page.getByLabel('Add an ingredient or additive to avoid');
    await avoidInput.fill('E621');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Remove e621 from avoid list' })
    ).toBeVisible();

    await page.getByRole('switch', { name: /Strict mode/i }).click();

    const stored = await page.evaluate(() =>
      window.localStorage.getItem('nutriscan_avoid_list_v1')
    );
    expect(stored).toBeTruthy();
    expect(stored).toContain('palm oil');
    expect(stored).toContain('e621');

    // Reload as a guest: the local list must come back without signing in.
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Remove palm oil from avoid list' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Remove e621 from avoid list' })
    ).toBeVisible();

    const fileInput = page.locator('input[type="file"][accept="image/jpeg,image/png,image/jpg"]');
    await fileInput.setInputFiles({
      name: 'label.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      ),
    });

    await expect(page.getByText('On your avoid list', { exact: true })).toHaveCount(2);
    await expect(page.getByText(/2 ingredients match your avoid list/)).toBeVisible();
    await expect(page.getByText('Capped at 40', { exact: true }).first()).toBeVisible();

    const params = new URL(streamUrl).searchParams;
    expect(params.get('avoid_ingredients')).toBe('palm oil,e621');
    expect(params.get('avoid_strict')).toBe('true');
  });
});
