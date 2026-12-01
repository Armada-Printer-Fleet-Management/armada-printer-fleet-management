import * as React from 'react';

import { cn } from '../lib/utils';

export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const toneClasses: Record<BadgeTone, string> = {
  success: 'border-success bg-success-tint text-success',
  warning: 'border-warning bg-warning-tint text-warning',
  error: 'border-error bg-error-tint text-error',
  info: 'border-info bg-info-tint text-info',
  neutral: 'border-border bg-secondary text-secondary-foreground',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ tone = 'neutral', className, children, ...props }, ref) => (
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
