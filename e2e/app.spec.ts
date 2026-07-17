import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'en-US', colorScheme: 'light' });

const pastedDiff = [
  'diff --git a/src/value.ts b/src/value.ts',
  'index 1234567..89abcde 100644',
  '--- a/src/value.ts',
  '+++ b/src/value.ts',
  '@@ -1 +1,2 @@',
  ' export const value = 1;',
  '+// TODO: add negative coverage',
  '',
].join('\n');

async function openHome(page: Page) {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Know what changed. Review what matters.' }),
  ).toBeVisible();
}

async function loadRiskyAndAnalyze(page: Page) {
  await openHome(page);
  await page.getByRole('button', { name: 'Load risky example' }).click();
  await expect(
    page.getByText('Synthetic demo: every credential is deliberately invalid test data.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Analyze diff' }).click();
  await expect(page.getByRole('heading', { name: 'Review analysis' })).toBeVisible();
}

test('shows the local-first home and disabled empty analysis state', async ({ page }) => {
  await openHome(page);

  await expect(page.getByText('Your code never leaves this browser.')).toBeVisible();
  await expect(page.getByTestId('diff-input')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analyze diff' })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Explainable risk rules' })).toBeVisible();
});

test('opens privacy details with the promised local data boundary', async ({ page }) => {
  await openHome(page);

  await page.getByRole('button', { name: 'Privacy' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Privacy by design' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('No backend or upload')).toBeVisible();
  await expect(dialog.getByText('Diffs and results are never saved to localStorage')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close privacy details' }).last().click();
  await expect(dialog).toBeHidden();
});

test('loads and analyzes the synthetic risky example', async ({ page }) => {
  await loadRiskyAndAnalyze(page);

  await expect(
    page.getByText('Synthetic demo: every credential is deliberately invalid test data.'),
  ).toBeVisible();
  await expect(page.locator('.score-block strong')).toHaveText('100');
  await expect(page.locator('.finding-list .finding')).toHaveCount(15);
  const syntheticCredential = page
    .locator('.finding')
    .filter({ hasText: 'Obviously synthetic GitHub-token-shaped value added' });
  await expect(syntheticCredential.locator('.severity-badge')).toHaveText('Low');
  await syntheticCredential.locator('.finding-summary').click();
  await expect(
    syntheticCredential.getByText('credentials.github-token', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.score-disclaimer')).toHaveText(
    'Risk score is a review aid, not a security verdict.',
  );
});

test('loads the safe example and reports no rule findings', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Load safe example' }).click();
  await page.getByRole('button', { name: 'Analyze diff' }).click();

  await expect(page.getByRole('heading', { name: 'Review analysis' })).toBeVisible();
  await expect(page.locator('.score-block strong')).toHaveText('0');
  await expect(page.getByText('No findings match the current filters.')).toBeVisible();
  await expect(page.locator('.file-row')).toHaveCount(2);
});

test('pastes a diff and analyzes it with the keyboard shortcut', async ({ page }) => {
  await openHome(page);
  const input = page.getByTestId('diff-input');
  await input.fill(pastedDiff);
  await input.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');

  await expect(page.getByRole('heading', { name: 'Review analysis' })).toBeVisible();
  await expect(
    page.locator('.finding-list').getByText('TODO, FIXME, or HACK marker added', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.finding-list .finding')).toHaveCount(1);
});

test('filters findings by severity, category, and file', async ({ page }) => {
  await loadRiskyAndAnalyze(page);
  const visibleCount = page.locator('.findings-section .section-heading-row p');

  await page.getByRole('combobox', { name: 'Severity' }).selectOption('High');
  await expect(visibleCount).toHaveText('5 / 15');
  await expect(page.locator('.finding-list .finding')).toHaveCount(5);

  await page.getByRole('combobox', { name: 'Severity' }).selectOption('all');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('database');
  await expect(visibleCount).toHaveText('4 / 15');

  await page.getByRole('combobox', { name: 'Category' }).selectOption('all');
  await page.getByRole('combobox', { name: 'File' }).selectOption('package.json');
  await expect(visibleCount).toHaveText('4 / 15');
});

test('searches findings using visible evidence and titles', async ({ page }) => {
  await loadRiskyAndAnalyze(page);

  await page.getByRole('searchbox', { name: 'Search findings' }).fill('write-all');
  await expect(page.locator('.findings-section .section-heading-row p')).toHaveText('1 / 15');
  await expect(page.getByText('Workflow requests write-all permissions')).toBeVisible();
});

test('switches to Simplified Chinese and keeps the preference', async ({ page }) => {
  await openHome(page);

  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(
    page.getByRole('heading', { name: '看清改了什么。聚焦真正重要的审查。' }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('diffsentry.language'))).toBe('zh-CN');

  await page.reload();
  await expect(
    page.getByRole('heading', { name: '看清改了什么。聚焦真正重要的审查。' }),
  ).toBeVisible();
});

test('switches the color theme and keeps the preference', async ({ page }) => {
  await openHome(page);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', /light|dark/);
  const initialTheme = await root.getAttribute('data-theme');
  const nextTheme = initialTheme === 'dark' ? 'light' : 'dark';

  await page.getByRole('button', { name: 'Switch color theme' }).click();
  await expect(root).toHaveAttribute('data-theme', nextTheme);
  expect(await page.evaluate(() => localStorage.getItem('diffsentry.theme'))).toBe(nextTheme);

  await page.reload();
  await expect(root).toHaveAttribute('data-theme', nextTheme);
});

test('copies the generated Markdown report to the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: 'http://127.0.0.1:4199',
  });
  await loadRiskyAndAnalyze(page);

  await page.getByRole('button', { name: 'Copy Markdown' }).click();
  await expect(page.getByRole('status')).toHaveText('Markdown copied to the clipboard.');
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('# DiffSentry Review Report');
  expect(clipboard).toContain('## PR review checklist');
  expect(clipboard).toContain('credentials.github-token');
});

test('returns to the input while preserving the analyzed diff in memory', async ({ page }) => {
  await loadRiskyAndAnalyze(page);
  await page.getByRole('button', { name: 'Back to input' }).click();

  await expect(
    page.getByRole('heading', { name: 'Know what changed. Review what matters.' }),
  ).toBeVisible();
  await expect(page.getByTestId('diff-input')).toHaveValue(/permissions: write-all/);
  await expect(
    page.getByText('Synthetic demo: every credential is deliberately invalid test data.'),
  ).toBeVisible();
});

test('uses header navigation to leave results and open how it works', async ({ page }) => {
  await loadRiskyAndAnalyze(page);
  await page.getByRole('link', { name: 'How it works' }).click();

  await expect(
    page.getByRole('heading', { name: 'Know what changed. Review what matters.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'A short path from diff to decision' }),
  ).toBeVisible();
});

test('keeps input and results usable at 390 by 844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await expect(page.getByRole('button', { name: 'Load safe example' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);

  await page.getByRole('button', { name: 'Load safe example' }).click();
  await page.getByRole('button', { name: 'Analyze diff' }).click();
  await expect(page.getByRole('button', { name: 'Back to input' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'PR review checklist' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);
});
