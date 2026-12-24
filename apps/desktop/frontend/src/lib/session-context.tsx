import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { Session } from '../gen/auth/v1/session_pb';
import { SIGN_IN_REQUIRED_EVENT } from '../ipc/pywebview';
import * as ipc from '../ipc/session';
import { announceSessionChanged } from './session-events';

interface SessionState {
  /** The signed-in user, or null when nobody is signed in. Its roles only decide what to show. */
  session: Session | null;
  loading: boolean;
  /** Runs the browser sign-in. Rejects when it fails, so the caller can say why. */
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionState | undefined>(undefined);

/** Holds who is signed in, read once from the backend, so every page agrees on it. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const current = await ipc.session();
      setSession(current.session ?? null);
    } catch {
      setSession(null);
    }
  }, []);

  const signIn = useCallback(async () => {
    const current = await ipc.signIn();
    setSession(current.session ?? null);
    announceSessionChanged();
  }, []);

  const signOut = useCallback(async () => {
    try {
      await ipc.signOut();
    } finally {
      // The backend forgets the session even when the provider is unreachable.
      setSession(null);
      announceSessionChanged();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    ipc
      .session()
      .then((current) => {
        if (!cancelled) setSession(current.session ?? null);
      })
      .catch(() => {
        // A session that cannot be read counts as signed out.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A call refused for want of a sign-in, such as after a change to your own role, means the
  // backend's session has changed; read it again.
  useEffect(() => {
    const onSignInRequired = () => void refresh();
    window.addEventListener(SIGN_IN_REQUIRED_EVENT, onSignInRequired);
    return () =>
      window.removeEventListener(SIGN_IN_REQUIRED_EVENT, onSignInRequired);
  }, [refresh]);

  const value = useMemo(
    () => ({ session, loading, signIn, signOut, refresh }),
    [session, loading, signIn, signOut, refresh],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}
