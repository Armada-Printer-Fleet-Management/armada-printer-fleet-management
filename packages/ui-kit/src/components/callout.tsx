import * as React from 'react';

import { cn } from '../lib/utils';
import { BadgeTone } from './badge';

const toneClasses: Record<BadgeTone, string> = {
  [BadgeTone.SUCCESS]: 'bg-success-tint text-success',
  [BadgeTone.WARNING]: 'bg-warning-tint text-warning',
  [BadgeTone.ERROR]: 'bg-error-tint text-error',
  [BadgeTone.INFO]: 'bg-info-tint text-info',
  [BadgeTone.NEUTRAL]: 'bg-secondary text-secondary-foreground',
};

export interface CalloutProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The same tones as Badge. */
  tone?: BadgeTone;
}

/**
 * A tinted box that sets a notice apart from the text around it. It has no role: give it
 * role="alert" when it reports something that has just gone wrong.
 */
const Callout = React.forwardRef<HTMLDivElement, CalloutProps>(
  ({ tone = BadgeTone.NEUTRAL, className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'rounded-md px-3 py-2 text-sm',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  ),
);
Callout.displayName = 'Callout';

export { Callout };
