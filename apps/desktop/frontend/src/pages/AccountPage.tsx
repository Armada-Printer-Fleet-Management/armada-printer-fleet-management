import {
  AccountSummary,
  Card,
  CardContent,
  requestFailureMessage,
  SignInControls,
} from '@armada/ui-kit';
import { useCallback, useEffect, useState } from 'react';

import type { User } from '../gen/auth/v1/user_pb';
import { signedInUser } from '../ipc/user';
import {
  desktopSignInWording,
  SIGNED_IN_EVENT,
  useSignIn,
} from '../lib/use-sign-in';
import { ipcFailure, roleLabel, statusBadge } from '../lib/user-labels';
import { routePaths } from '../routes';

type AccountState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string }
  | { status: 'ready'; user: User };

const reloadOnSignIn = () => undefined;

export function AccountPage() {
  const [state, setState] = useState<AccountState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // The page reloads on SIGNED_IN_EVENT, which covers this button and the sign-in prompt alike.
  const signIn = useSignIn(reloadOnSignIn);

  useEffect(() => {
    let cancelled = false;
    signedInUser()
      .then(({ user }) => {
        if (cancelled) return;
        setState(
          user
            ? { status: 'ready', user }
            : { status: 'error', message: requestFailureMessage('other') },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const failure = ipcFailure(error);
        setState(
          failure === 'signed-out'
            ? { status: 'signed-out' }
            : { status: 'error', message: requestFailureMessage(failure) },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    window.addEventListener(SIGNED_IN_EVENT, reload);
    return () => window.removeEventListener(SIGNED_IN_EVENT, reload);
  }, [reload]);

  return (
    <section className="grid max-w-2xl gap-6">
      <h1 className="text-3xl font-bold">{routePaths.account.label}</h1>
      <Card className="border-border">
        <CardContent className="pt-6">
          {state.status === 'loading' && (
            <div
              aria-busy="true"
              aria-label="Loading your account"
              className="flex items-start gap-4"
            >
              <div className="size-12 animate-pulse rounded-full bg-secondary" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-5 w-40 animate-pulse rounded bg-secondary" />
                <div className="h-4 w-56 animate-pulse rounded bg-secondary" />
              </div>
            </div>
          )}
          {state.status === 'signed-out' && (
            <div className="grid max-w-sm gap-4">
              <p>Sign in to see your account details.</p>
              <SignInControls
                status={signIn.state.status}
                error={signIn.state.error}
                onSignIn={signIn.start}
                onRestart={signIn.start}
                {...desktopSignInWording}
              />
            </div>
          )}
          {state.status === 'error' && (
            <div className="flex flex-wrap items-center gap-4">
              <p role="alert" className="text-error">
                {state.message}
              </p>
              <button
                type="button"
                onClick={reload}
                className="rounded-md bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Retry
              </button>
            </div>
          )}
          {state.status === 'ready' && (
            <AccountSummary
              firstName={state.user.firstName}
              lastName={state.user.lastName}
              email={state.user.email}
              roleLabel={roleLabel(state.user.role)}
              status={statusBadge(state.user.status)}
            />
          )}
        </CardContent>
      </Card>
    </section>
  );
}
