import * as React from 'react';

import type { AccountDetails } from '../lib/user-labels';
import { cn } from '../lib/utils';
import { Avatar } from './avatar';
import { Badge } from './badge';
import { Skeleton } from './skeleton';

interface AccountLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  avatar: React.ReactNode;
  name: React.ReactNode;
  email: React.ReactNode;
  badges: React.ReactNode;
}

// Shared by the summary and its skeleton, so one cannot change size without the other.
const AccountLayout = React.forwardRef<HTMLDivElement, AccountLayoutProps>(
  ({ avatar, name, email, badges, className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex items-start gap-4', className)}
      {...props}
    >
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="text-lg font-semibold break-words text-foreground">
          {name}
        </div>
        <div className="text-sm break-words text-muted-foreground">{email}</div>
        <div className="mt-1 flex flex-wrap gap-2">{badges}</div>
      </div>
    </div>
  ),
);
AccountLayout.displayName = 'AccountLayout';

export interface AccountSummaryProps extends React.HTMLAttributes<HTMLDivElement> {
  account: AccountDetails;
}

const AccountSummary = React.forwardRef<HTMLDivElement, AccountSummaryProps>(
  ({ account, ...props }, ref) => {
    const { firstName, lastName, email, role, status } = account;
    return (
      <AccountLayout
        ref={ref}
        avatar={<Avatar firstName={firstName} lastName={lastName} />}
        name={`${firstName} ${lastName}`}
        email={email}
        badges={
          <>
            <Badge tone={role.tone}>{role.label}</Badge>
            {status && <Badge tone={status.tone}>{status.label}</Badge>}
          </>
        }
        {...props}
      />
    );
  },
);
AccountSummary.displayName = 'AccountSummary';

// The bars are sized in the line height of the text they stand for.
const AccountSummarySkeleton = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>((props, ref) => (
  <div ref={ref} role="status" {...props}>
    <span className="sr-only">Loading your account</span>
    <AccountLayout
      aria-hidden="true"
      avatar={<Skeleton className="size-12 shrink-0 rounded-full" />}
      name={<Skeleton className="my-[0.15lh] h-[0.7lh] w-3/4" />}
      email={<Skeleton className="my-[0.15lh] h-[0.7lh] w-full" />}
      badges={
        <Skeleton className="flex rounded-full">
          <Badge className="invisible">Student</Badge>
        </Skeleton>
      }
    />
  </div>
));
AccountSummarySkeleton.displayName = 'AccountSummarySkeleton';

export { AccountSummary, AccountSummarySkeleton };
