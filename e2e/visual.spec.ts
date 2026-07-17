import { expect, test } from '@playwright/test';

test.use({ locale: 'en-US', colorScheme: 'dark' });

test('captures the final desktop result and verifies the mobile result layout', async ({
  page,
}) => {
  test.skip(
    Boolean(process.env.CI),
    'Documentation screenshots are generated during local release QA.',
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });

  const browserErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Load risky example' }).click();
  await page.getByRole('button', { name: 'Analyze diff' }).click();
  await expect(page.getByRole('heading', { name: 'Review analysis' })).toBeVisible();
  await expect(
    page.getByText('Synthetic demo: every credential is deliberately invalid test data.'),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('.site-header')).toBeVisible();
  await page.screenshot({
    path: 'docs/screenshot.png',
    animations: 'disabled',
    clip: { x: 0, y: 0, width: 1440, height: 1000 },
  });

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Back to input' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({ path: 'test-results/mobile-layout.png', animations: 'disabled' });
  expect(browserErrors).toEqual([]);
});
