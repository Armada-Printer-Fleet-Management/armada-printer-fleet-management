import {
  AccountSummary,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@armada/ui-kit';

import { useAuth } from '../lib/auth-context';
import { useCurrentUser } from '../lib/current-user';
import { roleLabel, statusBadge } from '../lib/user-labels';

const headerClass = 'rounded-t-lg bg-primary text-primary-foreground';

export function WelcomeCard() {
  const { user, loading } = useAuth();
  return (
    <Card className="min-h-48 overflow-hidden border-border">
      {loading ? (
        <WelcomeSkeleton />
      ) : user ? (
        // Keyed by the subject, so signing in as someone else loads them afresh.
        <SignedInWelcome key={user.profile.sub} subject={user.profile.sub} />
      ) : (
        <>
          <CardHeader className={headerClass}>
            <CardTitle className="text-2xl">Welcome</CardTitle>
          </CardHeader>
          <CardContent className="pt-6 text-muted-foreground">
            Sign in to see your account and your prints.
          </CardContent>
        </>
      )}
    </Card>
  );
}

function SignedInWelcome({ subject }: { subject: string }) {
  const { state, retry } = useCurrentUser(subject);
  if (state.kind === 'loading') return <WelcomeSkeleton />;
  if (state.kind === 'failed') {
    return (
      <>
        <CardHeader className={headerClass}>
          <CardTitle className="text-2xl">Welcome back</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4 pt-6">
          <p role="alert" className="text-error">
            {state.message}
          </p>
          <button
            type="button"
            onClick={retry}
            className="rounded-md bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Retry
          </button>
        </CardContent>
      </>
    );
  }
  const { user } = state;
  return (
    <>
      <CardHeader className={headerClass}>
        <CardTitle className="text-2xl">
          Welcome back, {user.firstName}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-6">
        <AccountSummary
          firstName={user.firstName}
          lastName={user.lastName}
          email={user.email}
          roleLabel={roleLabel(user.role)}
          status={statusBadge(user.status)}
        />
      </CardContent>
    </>
  );
}

function WelcomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your account">
      <div className={`h-[72px] ${headerClass}`} />
      <div className="flex items-start gap-4 p-6">
        <div className="size-12 animate-pulse rounded-full bg-secondary" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-5 w-40 animate-pulse rounded bg-secondary" />
          <div className="h-4 w-56 animate-pulse rounded bg-secondary" />
        </div>
      </div>
    </div>
  );
}
