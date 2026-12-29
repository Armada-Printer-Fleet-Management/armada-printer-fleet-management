import { afterEach, expect, it, vi } from 'vitest';

import {
  dateInputValue,
  endOfDay,
  formatDay,
  tomorrowInputValue,
} from './dates';

afterEach(() => {
  vi.useRealTimers();
});

it('pads a single-digit month and day, in local time', () => {
  expect(dateInputValue(new Date(2026, 2, 7, 23, 30))).toBe('2026-03-07');
});

it.each([
  ['a month end', new Date(2026, 0, 31, 12), '2026-02-01'],
  ['a year end', new Date(2026, 11, 31, 12), '2027-01-01'],
  ['an ordinary day', new Date(2026, 9, 1, 12), '2026-10-02'],
])('gives tomorrow across %s', (_, now, expected) => {
  vi.useFakeTimers();
  vi.setSystemTime(now);

  expect(tomorrowInputValue()).toBe(expected);
});

it('ends a date input value at the last second of that day, in local time', () => {
  expect(endOfDay('2026-10-01')).toEqual(new Date(2026, 9, 1, 23, 59, 59));
});

it('formats a day with a short month, the day and the year', () => {
  const date = new Date(2026, 9, 1);

  expect(formatDay(date)).toBe(
    date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  );
  expect(formatDay(date)).toContain('2026');
});
