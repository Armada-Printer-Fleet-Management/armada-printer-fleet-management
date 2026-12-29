import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

/** Where an app's signed-in session comes from. Each app supplies its own, over its own I/O. */
export interface SessionSource<T> {
  /** The current session, or null when nobody is signed in. */
  read: () => Promise<T | null>;
  /** Signs in and resolves with the new session, or null when the page leaves to sign in.
   *  Rejects when sign-in fails, so the caller can say why. */
  signIn: () => Promise<T | null>;
  signOut: () => Promise<void>;
  /** Calls onChange whenever the session may have changed, until the returned function runs. */
  subscribe: (onChange: () => void) => () => void;
}

export interface SessionState<T> {
  /** The signed-in session, or null when nobody is signed in. */
  session: T | null;
  /** True until the first read settles. */
  loading: boolean;
  signIn: () => Promise<void>;
  /** Forgets the session even when signing out fails. */
  signOut: () => Promise<void>;
  /** Reads the session again; one that cannot be read counts as signed out. */
  refresh: () => Promise<void>;
}

export interface SessionContext<T> {
  SessionProvider: (props: { children: ReactNode }) => ReactNode;
  useSession: () => SessionState<T>;
}

/** A provider and hook that hold who is signed in, read once from the source, so every page of
 *  the app agrees on it. */
export function createSessionContext<T>(
  source: SessionSource<T>,
): SessionContext<T> {
  const Context = createContext<SessionState<T> | undefined>(undefined);

  function SessionProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
      try {
        setSession(await source.read());
      } catch {
        setSession(null);
      }
    }, []);

    const signIn = useCallback(async () => {
      setSession(await source.signIn());
    }, []);

    const signOut = useCallback(async () => {
      try {
        await source.signOut();
      } finally {
        setSession(null);
      }
    }, []);

    // Subscribing to the source and reading it once are syncing with a system outside React,
    // which is what effects are for.
    useEffect(() => {
      let cancelled = false;
      source
        .read()
        .then((current) => {
          if (!cancelled) setSession(current);
        })
        .catch(() => {
          // A session that cannot be read counts as signed out.
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      const unsubscribe = source.subscribe(() => void refresh());
      return () => {
        cancelled = true;
        unsubscribe();
      };
    }, [refresh]);

    const value = useMemo(
      () => ({ session, loading, signIn, signOut, refresh }),
      [session, loading, signIn, signOut, refresh],
    );

    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useSession(): SessionState<T> {
    const context = useContext(Context);
    if (!context) {
      throw new Error('useSession must be used within a SessionProvider');
    }
    return context;
  }

  return { SessionProvider, useSession };
}
