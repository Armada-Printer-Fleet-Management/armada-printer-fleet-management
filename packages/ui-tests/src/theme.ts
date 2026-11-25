import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, type Page } from '@playwright/test';

export type Theme = 'light' | 'dark';
export const themes: readonly Theme[] = ['light', 'dark'];

const themeFolder = new URL('../../ui-kit/src/theme/', import.meta.url);

function themeFile(name: string): string {
  return readFileSync(fileURLToPath(new URL(name, themeFolder)), 'utf8');
}

/** A brand's colours: token names without the leading --, each with its #rrggbb per theme. */
export type Brand = Readonly<Record<string, Readonly<Record<Theme, string>>>>;

/**
 * Every colour token, such as --card, read from the --color-* utilities in ui-kit's tailwind.css.
 * Tokens that are not colours, such as --radius, have no such utility.
 */
export function colourTokenNames(): string[] {
  const utilities = themeFile('tailwind.css').matchAll(
    /--color-[a-z0-9-]+:\s*var\((--[a-z0-9-]+)\)/g,
  );
  return [...utilities].flatMap(([, token]) => token ?? []);
}

/**
 * A token's light and dark values: the brand's when it sets them, otherwise Frost and Graphite
 * from the token's light-dark() in defaults.css.
 */
export function tokenValues(
  name: string,
  brand: Brand = {},
): Readonly<Record<Theme, string>> {
  const branded = brand[name];
  if (branded) return branded;
  const pattern = new RegExp(
    `--${name}:[^;]*light-dark\\(\\s*(#[0-9a-f]+)\\s*,\\s*(#[0-9a-f]+)\\s*\\)`,
    'i',
  );
  const match = pattern.exec(themeFile('defaults.css'));
  if (!match?.[1] || !match[2]) {
    throw new Error(`--${name} has no light-dark() value in defaults.css`);
  }
  return { light: match[1], dark: match[2] };
}

/** #rrggbb as the rgb() string getComputedStyle reports. */
export function hexToRgb(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

// Tests check the state a colour settles in, so transitions are switched off rather than waited
// for.
const noMotion = `*, *::before, *::after {
  transition: none !important;
  animation: none !important;
}`;

/**
 * Opens a page with the OS reporting `theme`, then switches off motion. A page whose theme choice
 * is System, the default, follows the OS.
 */
export async function openPage(
  page: Page,
  path: string,
  theme: Theme,
): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(path);
  await page.addStyleTag({ content: noMotion });
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

/** Sets a brand's colours on an open page, through the --brand-* variables defaults.css reads. */
export async function applyBrand(page: Page, brand: Brand): Promise<void> {
  const variables = Object.entries(brand).map(
    ([name, { light, dark }]) =>
      `--brand-${name}: light-dark(${light}, ${dark});`,
  );
  await page.addStyleTag({ content: `:root { ${variables.join(' ')} }` });
}
