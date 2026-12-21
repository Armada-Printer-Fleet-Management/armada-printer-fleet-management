import { expect, type Page, test } from '@playwright/test';

import {
  applyBrand,
  type Brand,
  hexToRgb,
  type Theme,
  themes,
  tokenValues,
} from '../src';

// Made up, and unlike either default background, so drawing the default by mistake fails.
const testBrand: Brand = { background: { light: '#ffe8cc', dark: '#3b0a45' } };

async function expectTheme(
  page: Page,
  theme: Theme,
  brand?: Brand,
): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    hexToRgb(tokenValues('background', brand)[theme]),
  );
}

function themeChoice(page: Page, label: string) {
  // The radio itself is visually hidden; a person clicks the label drawn for it.
  return page.locator('label', {
    has: page.getByRole('radio', { name: label, exact: true }),
  });
}

const labels: Record<Theme, string> = { light: 'Light', dark: 'Dark' };
const opposite: Record<Theme, Theme> = { light: 'dark', dark: 'light' };

for (const theme of themes) {
  test(`choosing ${labels[theme]} shows the ${theme} theme`, async ({
    page,
  }) => {
    const other = opposite[theme];
    await page.emulateMedia({ colorScheme: other });
    await page.goto('/');
    await expectTheme(page, other);

    await themeChoice(page, labels[theme]).click();
    await expectTheme(page, theme);
  });

  test(`System follows an operating system set to ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/?theme=system');
    await expectTheme(page, theme);
  });

  test(`a brand replaces the default colours in the ${theme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/?theme=system');
    await applyBrand(page, testBrand);
    await expectTheme(page, theme, testBrand);
  });
}

test('System follows the operating system when it changes, without a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/?theme=system');
  await expectTheme(page, 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expectTheme(page, 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expectTheme(page, 'light');
});
