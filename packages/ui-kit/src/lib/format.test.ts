import { describe, expect, test } from 'vitest';

import { formatDuration } from './format';

describe('formatDuration', () => {
  test.each([
    [22, '22 s'],
    [245, '4 m 05 s'],
    [3 * 3600 + 42 * 60 + 10, '3 h 42 m'],
  ])('%i seconds reads as %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});
