// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';

import { HomeIcon } from '../icons/home-icon';
import { PrinterIcon } from '../icons/printer-icon';
import { ThemeProvider } from '../theme/theme-provider';
import { AccountMenu } from './account-menu';
import { NavRail, type NavRailLink } from './nav-rail';

afterEach(cleanup);

// jsdom has no matchMedia; the theme provider asks it whether the OS is in dark mode.
window.matchMedia = (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }) as unknown as MediaQueryList;

const TestLink: NavRailLink = ({ to, className, children }) => (
  <a href={to} className={className}>
    {children}
  </a>
);

const resolved = () => Promise.resolve();

function renderRail() {
  render(
    <ThemeProvider initialPreference="light">
      <NavRail
        link={TestLink}
        items={[{ path: '/', label: 'Home', icon: HomeIcon }]}
        footerItems={[{ path: '/prints', label: 'Prints', icon: PrinterIcon }]}
        profile={
          <AccountMenu
            account={{ kind: 'signed-out' }}
            onLogIn={resolved}
            onLogOut={resolved}
          />
        }
      />
    </ThemeProvider>,
  );
  return screen.getByRole('button', { name: 'Navigation labels' });
}

it('keeps the name of every link and the profile button when collapsed', async () => {
  const toggle = renderRail();

  await userEvent.click(toggle);

  expect(screen.getByRole('link', { name: 'Home' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Prints' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Profile' })).toBeTruthy();
});

it('reports whether it is expanded each time it is toggled', async () => {
  const toggle = renderRail();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');

  await userEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');

  await userEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});
