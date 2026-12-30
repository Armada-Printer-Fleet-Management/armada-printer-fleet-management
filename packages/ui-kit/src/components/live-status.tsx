import * as React from 'react';

import { cn } from '../lib/utils';

export interface LiveStatusProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** False while updates are failing. */
  live: boolean;
}

/** Whether what is on screen is keeping up with the server. */
export const LiveStatus = React.forwardRef<HTMLSpanElement, LiveStatusProps>(
  ({ live, className, ...props }, ref) => (
    <span
      ref={ref}
      className={cn(
        'flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-2 rounded-full',
          live ? 'bg-success' : 'bg-warning',
        )}
      />
      {live ? 'Live' : 'Reconnecting'}
    </span>
  ),
);
LiveStatus.displayName = 'LiveStatus';
