import { requestFailure, UserRole, UserStatus } from '@armada/api-client';
import {
  accountDetails,
  type AccountState,
  requestFailureMessage,
} from '@armada/ui-kit';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { apiClient } from './api';
import { useAuth } from './auth-context';

interface CurrentUser {
  account: AccountState;
  reload: () => void;
}

const CurrentUserContext = createContext<CurrentUser | undefined>(undefined);

const LOADING: AccountState = { kind: 'loading' };
const SIGNED_OUT: AccountState = { kind: 'signed-out' };

async function loadAccount(subject: string): Promise<AccountState> {
  try {
    const { user } = await apiClient.users.getUser({
      lookup: { case: 'identityProviderRef', value: subject },
    });
    return user
      ? {
          kind: 'ready',
          account: accountDetails({ UserRole, UserStatus }, user),
        }
      : { kind: 'failed', message: requestFailureMessage('other') };
  } catch (error) {
    return {
      kind: 'failed',
      message: requestFailureMessage(requestFailure(error)),
    };
  }
}

/** Loads the signed-in person's user record once, for every part of the page that shows it. */
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const subject = user?.profile.sub;
  // Kept with whose it is, so one person's details never show for another.
  const [loaded, setLoaded] = useState<{
    subject: string;
    account: AccountState;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (subject === undefined) return;
    let cancelled = false;
    void loadAccount(subject).then((account) => {
      if (!cancelled) setLoaded({ subject, account });
    });
    return () => {
      cancelled = true;
    };
  }, [subject, attempt]);

  const reload = useCallback(() => {
    setLoaded(null);
    setAttempt((count) => count + 1);
  }, []);

  const value = useMemo(() => {
    let account = LOADING;
    if (!loading && subject === undefined) account = SIGNED_OUT;
    else if (loaded && loaded.subject === subject) account = loaded.account;
    return { account, reload };
  }, [loading, subject, loaded, reload]);

  return (
    <CurrentUserContext.Provider value={value}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser(): CurrentUser {
  const context = useContext(CurrentUserContext);
  if (!context) {
    throw new Error('useCurrentUser must be used within a CurrentUserProvider');
  }
  return context;
}
