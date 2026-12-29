// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { BadgeTone } from './badge';
import { Callout } from './callout';

afterEach(cleanup);

it.each([
  [BadgeTone.SUCCESS, 'bg-success-tint', 'text-success'],
  [BadgeTone.WARNING, 'bg-warning-tint', 'text-warning'],
  [BadgeTone.ERROR, 'bg-error-tint', 'text-error'],
  [BadgeTone.INFO, 'bg-info-tint', 'text-info'],
] as const)('draws %s in its own theme colours', (tone, fill, text) => {
  render(<Callout tone={tone}>Notice</Callout>);

  const classes = screen.getByText('Notice').classList;
  expect(classes.contains(fill)).toBe(true);
  expect(classes.contains(text)).toBe(true);
});

it('is neutral unless told otherwise', () => {
  render(
    <>
      <Callout>Default</Callout>
      <Callout tone={BadgeTone.NEUTRAL}>Neutral</Callout>
    </>,
  );

  const classes = screen.getByText('Default').className;
  expect(classes).toContain('bg-secondary');
  expect(classes).toBe(screen.getByText('Neutral').className);
});

it('has no role unless given one', () => {
  render(
    <>
      <Callout>Static</Callout>
      <Callout role="alert">Failed</Callout>
    </>,
  );

  expect(screen.getByText('Static').getAttribute('role')).toBeNull();
  expect(screen.getByRole('alert').textContent).toBe('Failed');
});

it('lets a caller className win over the default', () => {
  render(<Callout className="px-6">Notice</Callout>);

  const classes = screen.getByText('Notice').classList;
  expect(classes.contains('px-6')).toBe(true);
  expect(classes.contains('px-3')).toBe(false);
});
