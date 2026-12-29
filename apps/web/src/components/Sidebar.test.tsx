// @vitest-environment jsdom

import { ThemeProvider } from '@armada/ui-kit';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Sidebar } from './Sidebar';

vi.mock('../lib/session-context', () => ({
  useSession: () => ({
    session: null,
    loading: false,
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
  }),
}));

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

function sidebar() {
  render(
    <ThemeProvider initialPreference="light">
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    </ThemeProvider>,
  );
  return screen.getByRole('navigation', { name: 'Main navigation' });
}

function wordmark(nav: HTMLElement) {
  const text = nav.querySelector('p');
  if (!text) throw new Error('the sidebar has no wordmark');
  return text;
}

it("shows the organization's name in place of the product name, and in the tab", () => {
  document.documentElement.style.setProperty('--brand-name', '"Sample Org"');

  const name = wordmark(sidebar());

  expect(name.textContent).toBe('Sample Org');
  expect(name.className).toContain('text-2xl');
  expect(document.title).toBe('Sample Org - Printer Fleet Management');
});

it('shows a long name smaller, wrapping to two lines', () => {
  const long = 'Faculty of Engineering Makerspace';
  document.documentElement.style.setProperty('--brand-name', `"${long}"`);

  const name = wordmark(sidebar());

  expect(name.textContent).toBe(long);
  expect(name.className).toContain('text-xl');
  expect(name.className).toContain('line-clamp-2');
});

it('shows the product name without a brand', () => {
  const name = wordmark(sidebar());

  expect(name.textContent).toBe('Armada');
  expect(name.className).toContain('text-4xl');
});
