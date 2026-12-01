// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { ThemeProvider } from '../theme/theme-provider';
import { AccountMenu, type AccountState } from './account-menu';
import { BadgeTone } from './badge';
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

const TestLink: NavRailLink = ({ to, children }) => <a href={to}>{children}</a>;

const resolved = () => Promise.resolve();

const READY = {
  kind: 'ready',
  account: {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    role: { label: 'Staff', tone: BadgeTone.NEUTRAL },
  },
} as const satisfies AccountState;

// jsdom keeps a popover display: none whether or not it is open, so card queries include hidden
// elements.
const hidden = { hidden: true };

function renderMenu(account: AccountState) {
  render(
    <ThemeProvider initialPreference="light">
      <NavRail
        link={TestLink}
        items={[]}
        profile={
          <AccountMenu
            account={account}
            onLogIn={resolved}
            onLogOut={resolved}
          />
        }
      />
    </ThemeProvider>,
  );
  return {
    button: screen.getByRole('button', { name: 'Profile' }),
    card: within(screen.getByLabelText('Your account')),
  };
}

it('shows the initials on the button and the account in the card', () => {
  const { button, card } = renderMenu(READY);

  expect(within(button).getByText('AL')).toBeTruthy();
  expect(card.getByText('Ada Lovelace')).toBeTruthy();
  expect(card.getByText('ada@example.com')).toBeTruthy();
  expect(card.getByText('Staff')).toBeTruthy();
  expect(card.getByRole('button', { name: 'Log out', ...hidden })).toBeTruthy();
});

it('shows a status only when the account has one', () => {
  renderMenu(READY);
  expect(screen.queryByText('Suspended')).toBeNull();
  cleanup();

  const { card } = renderMenu({
    ...READY,
    account: {
      ...READY.account,
      status: { label: 'Suspended', tone: BadgeTone.ERROR },
    },
  });
  expect(card.getByText('Suspended')).toBeTruthy();
});

it('announces that it is loading, with an icon in place of initials', () => {
  const { button, card } = renderMenu({ kind: 'loading' });

  expect(card.getByRole('status', hidden).textContent).toContain(
    'Loading your account',
  );
  expect(button.querySelector('svg')).toBeTruthy();
  expect(button.textContent).toBe('Profile');
});

it('explains a failed load and still offers Log out, without a Retry', () => {
  const { card } = renderMenu({ kind: 'failed', message: 'No luck.' });

  expect(card.getByRole('status', hidden).textContent).toBe('No luck.');
  expect(
    card.getAllByRole('button', hidden).map((button) => button.textContent),
  ).toEqual(['Log out']);
});

it('offers only Log in when nobody is signed in', () => {
  const { card } = renderMenu({ kind: 'signed-out' });

  expect(
    card.getAllByRole('button', hidden).map((button) => button.textContent),
  ).toEqual(['Log in']);
  expect(card.queryByRole('status', hidden)).toBeNull();
});
