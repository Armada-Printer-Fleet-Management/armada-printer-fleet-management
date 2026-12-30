import * as React from 'react';

import { AlertIcon } from '../icons/alert-icon';
import { cn } from '../lib/utils';

/** Warns about content that is still on screen, such as rows that may be out of date. */
export const WarningBanner = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    role="status"
    className={cn(
      'flex items-center gap-2 rounded-lg border border-warning bg-warning-tint px-3 py-2 text-xs text-foreground',
      className,
    )}
    {...props}
  >
    <AlertIcon className="size-4 shrink-0 text-warning" />
    <span>{children}</span>
  </div>
));
WarningBanner.displayName = 'WarningBanner';
