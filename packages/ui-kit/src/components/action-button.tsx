import * as React from 'react';

import { cn } from '../lib/utils';
import { FloatingTooltip, useTooltipAnchor } from './floating-tooltip';

const NOT_AVAILABLE = 'Not available yet';

/** A button that, without an onClick, is disabled and says on hover that it does nothing yet. */
export function ActionButton({
  onClick,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const reasonId = React.useId();
  const { anchor, anchorProps } = useTooltipAnchor();
  const unavailable = !onClick;
  return (
    // The tooltip hangs on the wrapper, since React drops a disabled button's mouse events.
    <span className="flex shrink-0" {...(unavailable && anchorProps)}>
      <button
        type="button"
        disabled={unavailable}
        aria-describedby={unavailable ? reasonId : undefined}
        onClick={onClick}
        className={cn(
          'flex-1 cursor-pointer disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      {unavailable && (
        <span id={reasonId} hidden>
          {NOT_AVAILABLE}
        </span>
      )}
      {unavailable && anchor && (
        <FloatingTooltip anchor={anchor}>{NOT_AVAILABLE}</FloatingTooltip>
      )}
    </span>
  );
}
