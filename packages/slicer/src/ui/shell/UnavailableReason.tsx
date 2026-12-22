import { Tooltip, type TooltipSide } from '@armada/ui-kit';
import { useId } from 'react';
import type * as React from 'react';

/** How a button that cannot run yet looks: muted, with a not-allowed cursor. Callers add its fill. */
export const UNAVAILABLE_CLASS =
  'aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground';

export interface UnavailableReasonProps {
  /** Why the wrapped button cannot run now; unset when it can. */
  reason: string | undefined;
  side?: TooltipSide;
  className?: string;
  /** Renders the button, given the attributes that mark it unavailable and describe why. */
  children: (unavailable: {
    'aria-disabled'?: true;
    'aria-describedby'?: string;
  }) => React.ReactNode;
}

/**
 * Wraps a button that sometimes cannot run. While it cannot, the button stays focusable and its
 * tooltip and description say why, rather than a disabled button that explains nothing.
 */
export function UnavailableReason({
  reason,
  side = 'bottom',
  className,
  children,
}: UnavailableReasonProps) {
  const reasonId = useId();
  if (!reason) return <span className={className}>{children({})}</span>;
  return (
    <Tooltip label={reason} side={side} className={className}>
      {children({ 'aria-disabled': true, 'aria-describedby': reasonId })}
      {/* The tooltip is hidden from assistive technology, so the reason is the button's
          description. Hidden, it is read only as that description, never twice. */}
      <span id={reasonId} hidden>
        {reason}
      </span>
    </Tooltip>
  );
}
