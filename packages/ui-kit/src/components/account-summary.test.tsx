// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AccountSummary } from './account-summary';
import { Avatar } from './avatar';
import { Badge, BadgeTone } from './badge';

afterEach(cleanup);

it('shows initials from the first and last name, hidden from screen readers', () => {
  render(<Avatar data-testid="avatar" firstName="ada" lastName=" lovelace" />);

  const avatar = screen.getByTestId('avatar');
  expect(avatar.textContent).toBe('AL');
  expect(avatar.getAttribute('aria-hidden')).toBe('true');
});

it.each<[BadgeTone, string]>([
  [BadgeTone.SUCCESS, 'bg-success-tint'],
  [BadgeTone.WARNING, 'bg-warning-tint'],
  [BadgeTone.ERROR, 'bg-error-tint'],
  [BadgeTone.INFO, 'bg-info-tint'],
  [BadgeTone.NEUTRAL, 'bg-secondary'],
])('gives a %s badge its own token classes', (tone, fill) => {
  render(<Badge tone={tone}>Label</Badge>);

  expect(screen.getByText('Label').classList.contains(fill)).toBe(true);
});

it('draws a badge as neutral when no tone is given', () => {
  render(<Badge>Label</Badge>);

  expect(screen.getByText('Label').classList.contains('bg-secondary')).toBe(
    true,
  );
});

const ADA = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  role: { label: 'Student', tone: BadgeTone.NEUTRAL },
};

it('shows the name, email and role, and no status for an active account', () => {
  render(<AccountSummary account={ADA} />);

  expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  expect(screen.getByText('ada@example.com')).toBeTruthy();
  expect(screen.getByText('Student')).toBeTruthy();
  expect(screen.queryByText('Active')).toBeNull();
});

it('shows the status when the account has one to show', () => {
  render(
    <AccountSummary
      account={{
        ...ADA,
        status: { label: 'Suspended', tone: BadgeTone.ERROR },
      }}
    />,
  );

  expect(
    screen.getByText('Suspended').classList.contains('bg-error-tint'),
  ).toBe(true);
});
