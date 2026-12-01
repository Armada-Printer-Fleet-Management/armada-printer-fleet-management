// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AccountSummary } from './account-summary';
import { Avatar } from './avatar';
import { Badge, type BadgeTone } from './badge';

afterEach(cleanup);

it('shows initials from the first and last name, hidden from screen readers', () => {
  render(<Avatar data-testid="avatar" firstName="ada" lastName=" lovelace" />);

  const avatar = screen.getByTestId('avatar');
  expect(avatar.textContent).toBe('AL');
  expect(avatar.getAttribute('aria-hidden')).toBe('true');
});

it.each<[BadgeTone, string]>([
  ['success', 'bg-success-tint'],
  ['warning', 'bg-warning-tint'],
  ['error', 'bg-error-tint'],
  ['info', 'bg-info-tint'],
  ['neutral', 'bg-secondary'],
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

it('shows the name, email, role and status', () => {
  render(
    <AccountSummary
      firstName="Ada"
      lastName="Lovelace"
      email="ada@example.com"
      roleLabel="Student"
      status={{ label: 'Account active', tone: 'success' }}
    />,
  );

  expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  expect(screen.getByText('ada@example.com')).toBeTruthy();
  expect(screen.getByText('Student')).toBeTruthy();
  expect(screen.getByText('Account active')).toBeTruthy();
});
