import * as React from 'react';

import { cn } from '../lib/utils';

/** Where the bubble sits beside the wrapped control. */
export type TooltipSide = 'right' | 'top' | 'bottom' | 'bottom-start';

const SIDE_CLASSES: Record<TooltipSide, string> = {
  right: 'top-1/2 left-full ml-2 -translate-y-1/2',
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
  'bottom-start': 'top-full left-0 mt-2',
};

/** How every tooltip bubble looks, for a component that has to place its own. */
export const TOOLTIP_BUBBLE =
  'pointer-events-none z-10 rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background';

export interface TooltipProps extends React.HTMLAttributes<HTMLSpanElement> {
  label: React.ReactNode;
  side?: TooltipSide;
}

// The bubble is hidden from assistive technology, so the wrapped control must carry its own
// accessible name. It shows on hover and on keyboard focus, but not on the focus a mouse click
// leaves behind, which would keep it open after the pointer has gone.
const Tooltip = React.forwardRef<HTMLSpanElement, TooltipProps>(
  ({ label, side = 'right', className, children, ...props }, ref) => (
    <span
      ref={ref}
      className={cn('group/tooltip relative inline-flex', className)}
      {...props}
    >
      {children}
      <span
        aria-hidden="true"
        className={cn(
          TOOLTIP_BUBBLE,
          'absolute opacity-0 transition-opacity group-has-[:focus-visible]/tooltip:opacity-100 group-hover/tooltip:opacity-100',
          SIDE_CLASSES[side],
        )}
      >
        {label}
      </span>
    </span>
  ),
);
Tooltip.displayName = 'Tooltip';

export { Tooltip };
