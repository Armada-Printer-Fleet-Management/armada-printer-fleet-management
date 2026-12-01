import { requestFailure, type User } from '@armada/api-client';
import { requestFailureMessage } from '@armada/ui-kit';
import { useCallback, useEffect, useState } from 'react';

import { apiClient } from './api';

export type CurrentUser =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; user: User };

/** The signed-in person's user record, found by the identity provider's subject for them. */
export function useCurrentUser(subject: string) {
  const [state, setState] = useState<CurrentUser>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiClient.users
      .getUser({ lookup: { case: 'identityProviderRef', value: subject } })
      .then(({ user }) => {
        if (cancelled) return;
        setState(
          user
            ? { kind: 'ready', user }
            : { kind: 'failed', message: requestFailureMessage('other') },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          kind: 'failed',
          message: requestFailureMessage(requestFailure(error)),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [subject, attempt]);

  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}
