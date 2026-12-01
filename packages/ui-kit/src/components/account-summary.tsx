import * as React from 'react';

import { cn } from '../lib/utils';
import { Avatar } from './avatar';
import { Badge, type BadgeTone } from './badge';

export interface AccountSummaryProps extends React.HTMLAttributes<HTMLDivElement> {
  firstName: string;
  lastName: string;
  email: string;
  roleLabel: string;
  status: { label: string; tone: BadgeTone };
}

const AccountSummary = React.forwardRef<HTMLDivElement, AccountSummaryProps>(
  (
    { firstName, lastName, email, roleLabel, status, className, ...props },
    ref,
  ) => (
    <div
      ref={ref}
      className={cn('flex items-start gap-4', className)}
      {...props}
    >
      <Avatar firstName={firstName} lastName={lastName} />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="truncate text-lg font-semibold text-foreground">
          {firstName} {lastName}
        </p>
        <p className="truncate text-sm text-muted-foreground">{email}</p>
        <p className="text-sm text-muted-foreground">{roleLabel}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
      </div>
    </div>
  ),
);
AccountSummary.displayName = 'AccountSummary';

export { AccountSummary };
