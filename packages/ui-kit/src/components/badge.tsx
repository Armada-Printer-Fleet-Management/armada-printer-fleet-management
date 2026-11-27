import * as React from 'react';

import { cn } from '../lib/utils';

export enum BadgeTone {
  SUCCESS = 'success',
  WARNING = 'warning',
  ERROR = 'error',
  INFO = 'info',
  NEUTRAL = 'neutral',
}

const toneClasses: Record<BadgeTone, string> = {
  [BadgeTone.SUCCESS]: 'border-success bg-success-tint text-success',
  [BadgeTone.WARNING]: 'border-warning bg-warning-tint text-warning',
  [BadgeTone.ERROR]: 'border-error bg-error-tint text-error',
  [BadgeTone.INFO]: 'border-info bg-info-tint text-info',
  [BadgeTone.NEUTRAL]: 'border-border bg-secondary text-secondary-foreground',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ tone = BadgeTone.NEUTRAL, className, children, ...props }, ref) => (
    <span
      ref={ref}
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  ),
);
Badge.displayName = 'Badge';

export { Badge };
