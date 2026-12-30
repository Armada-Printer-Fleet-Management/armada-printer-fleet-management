// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { QueueHeader } from './queue-header';

const CODE = 'ENME-7Q4K';
const COULD_NOT_COPY = 'Could not copy. Select the code and copy it by hand.';

beforeEach(() => {
  // Moves on with real time too, which the testing library's own waiting relies on.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Draws a queue's header and presses its copy button. */
async function pressCopy({ clipboardWorks }: { clipboardWorks: boolean }) {
  // Gives jsdom a clipboard, which it does not have.
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const write = vi.spyOn(navigator.clipboard, 'writeText');
  if (!clipboardWorks) write.mockRejectedValue(new Error('not allowed'));
  const view = render(
    <QueueHeader name="ENME 561" accepting joinCode={CODE} />,
  );
  await user.click(screen.getByRole('button', { name: 'Copy join code' }));
  return view;
}

it('shows Copied in place of the code for a moment, then the code again', async () => {
  await pressCopy({ clipboardWorks: true });

  expect((await screen.findByRole('status')).textContent).toBe('Copied');
  expect(screen.queryByText(CODE)).toBeNull();

  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByText(CODE)).toBeTruthy();
  expect(screen.queryByText('Copied')).toBeNull();
});

it('says how to copy by hand when copying fails, and leaves the code in view', async () => {
  await pressCopy({ clipboardWorks: false });

  expect((await screen.findByRole('alert')).textContent).toBe(COULD_NOT_COPY);
  expect(screen.getByText(CODE)).toBeTruthy();
  expect(screen.queryByText('Copied')).toBeNull();
});

it('shows the code of the next queue at once, even just after copying', async () => {
  const { rerender } = await pressCopy({ clipboardWorks: true });
  expect(await screen.findByText('Copied')).toBeTruthy();

  rerender(<QueueHeader name="General" accepting joinCode="GENL-2B8W" />);

  expect(screen.getByText('GENL-2B8W')).toBeTruthy();
  expect(screen.queryByText('Copied')).toBeNull();
});
