import { test, expect } from '@playwright/test';

const PUBLIC_ROUTES = ['/', '/how-it-works', '/terms'];

for (const route of PUBLIC_ROUTES) {
  test(`${route} renders without console errors or horizontal overflow`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.route('**/health', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' })
    );

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(route);
    await page.waitForLoadState('domcontentloaded');

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);
    expect(errors).toEqual([]);
  });
}
