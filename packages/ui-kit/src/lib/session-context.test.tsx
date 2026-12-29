// @vitest-environment jsdom

import {
  act,
  cleanup,
  render,
  renderHook,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { createSessionContext, type SessionSource } from './session-context';

interface Account {
  name: string;
}

const ADA: Account = { name: 'Ada' };

afterEach(() => {
  cleanup();
});

// A source whose calls are spies, and whose reported changes the test fires by hand.
function fakeSource(overrides: Partial<SessionSource<Account>> = {}) {
  const listeners = new Set<() => void>();
  const source = {
    read: vi.fn<() => Promise<Account | null>>(() => Promise.resolve(null)),
    signIn: vi.fn<() => Promise<Account | null>>(() => Promise.resolve(ADA)),
    signOut: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    subscribe: vi.fn((onChange: () => void) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    }),
    ...overrides,
  };
  const reportChange = () => {
    for (const listener of listeners) listener();
  };
  return { source, listeners, reportChange };
}

function renderSession(source: SessionSource<Account>) {
  const { SessionProvider, useSession } = createSessionContext(source);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionProvider>{children}</SessionProvider>
  );
  return renderHook(() => useSession(), { wrapper });
}

it('is loading until the first read, then holds the session it read', async () => {
  const { source } = fakeSource({ read: () => Promise.resolve(ADA) });

  const { result } = renderSession(source);

  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.session).toEqual(ADA);
});

it('counts a first read that fails as signed out', async () => {
  const { source } = fakeSource({
    read: () => Promise.reject(new Error('unreachable')),
  });

  const { result } = renderSession(source);

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.session).toBeNull();
});

it('holds the session that signing in returns', async () => {
  const { source } = fakeSource();
  const { result } = renderSession(source);
  await waitFor(() => expect(result.current.loading).toBe(false));

  await act(() => result.current.signIn());

  expect(result.current.session).toEqual(ADA);
});

it('forgets the session on sign-out, even when signing out fails', async () => {
  const { source } = fakeSource({
    read: () => Promise.resolve(ADA),
    signOut: () => Promise.reject(new Error('unreachable')),
  });
  const { result } = renderSession(source);
  await waitFor(() => expect(result.current.session).toEqual(ADA));

  await act(async () => {
    await expect(result.current.signOut()).rejects.toThrow('unreachable');
  });

  expect(result.current.session).toBeNull();
});

it('reads the session again when the source reports a change', async () => {
  const { source, reportChange } = fakeSource();
  const { result } = renderSession(source);
  await waitFor(() => expect(result.current.loading).toBe(false));
  vi.mocked(source.read).mockResolvedValue(ADA);

  act(() => reportChange());

  await waitFor(() => expect(result.current.session).toEqual(ADA));
});

it('stops listening to the source once unmounted', async () => {
  const { source, listeners } = fakeSource();
  const { result, unmount } = renderSession(source);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(listeners.size).toBe(1);

  unmount();

  expect(listeners.size).toBe(0);
});

it('throws when used outside its provider', () => {
  const { useSession } = createSessionContext(fakeSource().source);
  function Reader() {
    useSession();
    return null;
  }
  // React reports the thrown error to the console as well; keep the test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);

  expect(() => render(<Reader />)).toThrow(
    'useSession must be used within a SessionProvider',
  );
});
