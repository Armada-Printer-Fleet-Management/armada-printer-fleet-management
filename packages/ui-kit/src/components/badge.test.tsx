// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { Badge, BadgeTone } from './badge';

afterEach(cleanup);

it.each([
  [BadgeTone.SUCCESS, 'bg-success-tint', 'text-success'],
  [BadgeTone.WARNING, 'bg-warning-tint', 'text-warning'],
  [BadgeTone.ERROR, 'bg-error-tint', 'text-error'],
  [BadgeTone.INFO, 'bg-info-tint', 'text-info'],
] as const)('draws %s in its own theme colours', (tone, fill, text) => {
  render(<Badge tone={tone}>Label</Badge>);

  const classes = screen.getByText('Label').classList;
  expect(classes.contains(fill)).toBe(true);
  expect(classes.contains(text)).toBe(true);
});

it('is neutral unless told otherwise', () => {
  render(
    <>
      <Badge>Default</Badge>
      <Badge tone={BadgeTone.NEUTRAL}>Neutral</Badge>
    </>,
  );

  const classes = screen.getByText('Default').className;
  expect(classes).toContain('bg-secondary');
  expect(classes).toBe(screen.getByText('Neutral').className);
});

it('lets a caller className win over the default', () => {
  render(<Badge className="px-4">Label</Badge>);

  const classes = screen.getByText('Label').classList;
  expect(classes.contains('px-4')).toBe(true);
  expect(classes.contains('px-2.5')).toBe(false);
});
