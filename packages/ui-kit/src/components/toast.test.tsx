// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { BadgeTone } from './badge';
import { ToastProvider, useToast } from './toast';

type Send = ReturnType<typeof useToast>['toast'];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Renders a provider and returns its toast function, called inside act like a user's action.
function renderToasts(duration = 1000) {
  let send: Send = () => undefined;
  function Capture() {
    send = useToast().toast;
    return null;
  }
  render(
    <ToastProvider duration={duration}>
      <Capture />
    </ToastProvider>,
  );
  return (...args: Parameters<Send>) => {
    act(() => send(...args));
  };
}

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

it.each([
  [BadgeTone.SUCCESS, 'bg-success-tint', 'text-success'],
  [BadgeTone.INFO, 'bg-info-tint', 'text-info'],
  [BadgeTone.ERROR, 'bg-error-tint', 'text-error'],
  [undefined, 'bg-card', 'text-card-foreground'],
] as const)('shows a %s message in its own colours', (tone, fill, text) => {
  const toast = renderToasts();

  toast('Saved.', { tone });

  const message = screen.getByText('Saved.').parentElement;
  expect(message?.classList.contains(fill)).toBe(true);
  expect(message?.classList.contains(text)).toBe(true);
});

it('reports an error as an alert and anything else as a status, in a polite live region', () => {
  const toast = renderToasts();

  toast('Saved.', { tone: BadgeTone.SUCCESS });
  toast('Failed.', { tone: BadgeTone.ERROR });

  expect(screen.getByRole('status').textContent).toContain('Saved.');
  expect(screen.getByRole('alert').textContent).toContain('Failed.');
  expect(
    screen.getByRole('status').parentElement?.getAttribute('aria-live'),
  ).toBe('polite');
});

it('goes away once its time is up, and not before', () => {
  const toast = renderToasts(1000);
  toast('Saved.');

  wait(999);
  expect(screen.queryByText('Saved.')).not.toBeNull();
  wait(1);
  expect(screen.queryByText('Saved.')).toBeNull();
});

it.each([
  ['the pointer', fireEvent.mouseEnter, fireEvent.mouseLeave],
  ['keyboard focus', fireEvent.focus, fireEvent.blur],
] as const)('stays while %s is on it', (_, enter, leave) => {
  const toast = renderToasts(1000);
  toast('Saved.');
  const message = screen.getByRole('status');

  enter(message);
  wait(5000);
  expect(screen.queryByText('Saved.')).not.toBeNull();

  leave(message);
  wait(1000);
  expect(screen.queryByText('Saved.')).toBeNull();
});

it('removes only the message whose Dismiss is pressed', () => {
  const toast = renderToasts();
  toast('First.');
  toast('Second.');

  const first = screen.getByText('First.').parentElement;
  if (!first) throw new Error('no message');
  fireEvent.click(within(first).getByRole('button', { name: 'Dismiss' }));

  expect(screen.queryByText('First.')).toBeNull();
  expect(screen.queryByText('Second.')).not.toBeNull();
});

it('keeps the newest three', () => {
  const toast = renderToasts();

  for (const message of ['One.', 'Two.', 'Three.', 'Four.']) toast(message);

  expect(screen.queryByText('One.')).toBeNull();
  for (const message of ['Two.', 'Three.', 'Four.']) {
    expect(screen.queryByText(message)).not.toBeNull();
  }
});

it('keeps messages until dismissed when the duration is Infinity', () => {
  const toast = renderToasts(Infinity);
  toast('Saved.');

  wait(60 * 60 * 1000);

  expect(screen.queryByText('Saved.')).not.toBeNull();
});

it('refuses useToast outside a ToastProvider', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);

  expect(() => renderHook(() => useToast())).toThrow(
    'useToast must be used within a ToastProvider',
  );
});
