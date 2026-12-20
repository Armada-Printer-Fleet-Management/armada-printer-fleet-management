import {
  accountDetails,
  type AccountState,
  requestFailureMessage,
} from '@armada/ui-kit';
import { useCallback, useEffect, useRef, useState } from 'react';

import { UserRole, UserStatus } from '../gen/auth/v1/user_pb';
import { session } from '../ipc/session';
import { signedInUser } from '../ipc/user';
import { ipcFailure } from './ipc-failure';
import { SIGNED_IN_EVENT } from './use-sign-in';

const LOADING: AccountState = { kind: 'loading' };
const SIGNED_OUT: AccountState = { kind: 'signed-out' };

async function hasSession() {
  return (await session()).session !== undefined;
}

async function loadAccount(): Promise<AccountState> {
  try {
    // Asked first, because signedInUser() without a session opens the sign-in prompt.
    if (!(await hasSession())) return SIGNED_OUT;
    const { user } = await signedInUser();
    return user
      ? {
          kind: 'ready',
          account: accountDetails({ UserRole, UserStatus }, user),
        }
      : { kind: 'failed', message: requestFailureMessage('other') };
  } catch (error) {
    const failure = ipcFailure(error);
    return failure === 'signed-out'
      ? SIGNED_OUT
      : { kind: 'failed', message: requestFailureMessage(failure) };
  }
}

/** The signed-in operator's account, loaded with the app and after every sign-in. */
export function useCurrentUser() {
  const [account, setAccount] = useState<AccountState>(LOADING);
  // Only the latest request may change the screen, so a late reply never shows someone who has
  // since signed out.
  const latest = useRef(0);

  const ignoreReplies = useCallback(() => {
    latest.current++;
  }, []);

  const show = useCallback((request: Promise<AccountState>) => {
    const current = ++latest.current;
    void request.then((next) => {
      if (current === latest.current) setAccount(next);
    });
  }, []);

  const reload = useCallback(() => {
    setAccount(LOADING);
    show(loadAccount());
  }, [show]);

  useEffect(() => {
    show(loadAccount());
    window.addEventListener(SIGNED_IN_EVENT, reload);
    return () => {
      ignoreReplies();
      window.removeEventListener(SIGNED_IN_EVENT, reload);
    };
  }, [show, reload, ignoreReplies]);

  /** Loads again unless the operator is already shown, then only checks they are signed in. */
  const refresh = () => {
    if (account.kind !== 'ready') {
      if (account.kind === 'failed') setAccount(LOADING);
      show(loadAccount());
      return;
    }
    show(
      hasSession()
        .then((signedIn) => (signedIn ? account : SIGNED_OUT))
        .catch(() => account),
    );
  };

  const clear = () => {
    ignoreReplies();
    setAccount(SIGNED_OUT);
  };

  return { account, refresh, clear };
}
