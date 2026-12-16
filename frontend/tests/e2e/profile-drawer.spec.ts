import { test, expect } from '@playwright/test';

test.describe('Profile drawer', () => {
  test('loads profile once and stays visible without a loading flicker loop', async ({ page }) => {
    const corsHeaders = { 'access-control-allow-origin': '*' };
    const profile = {
      allergies: ['milk'],
      is_diabetic: false,
      is_vegan: true,
      avoid_ingredients: ['palm oil'],
      avoid_strict: true,
    };

    let profileGetCount = 0;

    await page.route('**/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: '{"status":"ok"}',
      })
    );

    await page.route('**/api/profile*', (route) => {
      if (route.request().method() === 'GET') {
        profileGetCount += 1;
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify(profile),
      });
    });

    await page.addInitScript(() => {
      const session = {
        access_token: 'test-access-token',
        refresh_token: 'test-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: 'test-user-1',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'test@example.com',
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      };
      document.cookie = `sb-placeholder-auth-token=${encodeURIComponent(
        JSON.stringify(session)
      )}; path=/`;
    });

    await page.goto('/');

    const profileButton = page.getByRole('button', { name: 'Dietary Profile' });
    await expect(profileButton).toBeVisible();
    await profileButton.click();

    const drawer = page.getByRole('dialog', { name: 'Profile' });
    await expect(drawer.getByText('Allergy tags')).toBeVisible();
    await expect(
      drawer.getByRole('button', { name: 'Remove palm oil from avoid list' })
    ).toBeVisible();

    const countAfterOpen = profileGetCount;
    await page.waitForTimeout(1500);

    expect(profileGetCount).toBe(countAfterOpen);
    await expect(drawer.getByText('Allergy tags')).toBeVisible();
    await expect(
      drawer.getByRole('button', { name: 'Remove palm oil from avoid list' })
    ).toBeVisible();
  });
});
