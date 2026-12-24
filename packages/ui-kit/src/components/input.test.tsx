// @vitest-environment jsdom

import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { Input } from './input';

afterEach(cleanup);

it('passes native props through and hands its ref the input', () => {
  const ref = React.createRef<HTMLInputElement>();
  render(
    <Input
      ref={ref}
      aria-label="Access ends"
      type="date"
      min="2027-01-01"
      value="2027-02-03"
      onChange={() => undefined}
      required
    />,
  );

  const input = screen.getByLabelText<HTMLInputElement>('Access ends');
  expect(ref.current).toBe(input);
  expect(input.type).toBe('date');
  expect(input.min).toBe('2027-01-01');
  expect(input.value).toBe('2027-02-03');
  expect(input.required).toBe(true);
});

it('lets a caller className win over the default', () => {
  render(<Input aria-label="Name" className="px-1" />);

  const classes = screen.getByLabelText('Name').classList;
  expect(classes.contains('px-1')).toBe(true);
  expect(classes.contains('px-3')).toBe(false);
});
