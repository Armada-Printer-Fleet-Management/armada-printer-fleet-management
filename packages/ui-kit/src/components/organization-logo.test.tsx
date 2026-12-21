// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type ThemePreference, ThemeProvider } from '../theme/theme-provider';
import { OrganizationLogo } from './organization-logo';

const LIGHT = '/api/brand/logo/light?v=1';
const DARK = 'data:image/svg+xml;base64,PHN2Zy8+';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

function brand(name: string, light: string, dark: string) {
  const root = document.documentElement.style;
  root.setProperty('--brand-name', `"${name}"`);
  root.setProperty('--brand-logo-light', `url("${light}")`);
  root.setProperty('--brand-logo-dark', `url("${dark}")`);
}

function logo(preference: ThemePreference) {
  render(
    <ThemeProvider initialPreference={preference}>
      <OrganizationLogo />
    </ThemeProvider>,
  );
  return screen.getByRole('img');
}

it.each([
  ['light', LIGHT],
  ['dark', DARK],
] as const)(
  "draws the brand's %s logo, linked or embedded, named after the organization",
  (theme, src) => {
    brand('Sample Org', LIGHT, DARK);

    const image = logo(theme);

    expect(image.getAttribute('src')).toBe(src);
    expect(image.getAttribute('alt')).toBe('Sample Org');
  },
);

function defaultLogo(preference: ThemePreference) {
  const src = logo(preference).getAttribute('src');
  cleanup();
  return src;
}

it('draws the Armada logo for the theme without a brand', () => {
  const light = defaultLogo('light');
  const image = logo('dark');

  expect(image.getAttribute('src')).not.toBe(light);
  expect(image.getAttribute('src')).not.toBe(DARK);
  expect(image.getAttribute('alt')).toBe('Organization logo');
});

it('ignores a logo from anywhere but the server or embedded in the page', () => {
  const armada = defaultLogo('light');
  brand('Sample Org', 'https://localhost/elsewhere.svg', DARK);

  expect(logo('light').getAttribute('src')).toBe(armada);
});
