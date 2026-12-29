import * as React from 'react';

import { ChevronLeftIcon } from '../icons/chevron-left-icon';
import { cn } from '../lib/utils';

interface PopoverContextValue {
  contentId: string;
  anchorName: string;
  onOpenChange?: (open: boolean) => void;
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null);

function usePopoverContext(part: string): PopoverContextValue {
  const context = React.useContext(PopoverContext);
  if (!context) throw new Error(`${part} must be inside a Popover`);
  return context;
}

export interface PopoverProps {
  /** Called whenever the content opens or closes, however it happened. */
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

/**
 * A panel that opens under its trigger, on the native popover: a click elsewhere or Escape closes
 * it, and focus returns to the trigger. Open or close it from code through PopoverContent's ref,
 * with the element's own showPopover() and hidePopover().
 */
function Popover({ onOpenChange, children }: PopoverProps) {
  const id = React.useId();
  const context = React.useMemo(
    () => ({
      contentId: `popover${id}`,
      // CSS anchor names are dashed identifiers, which useId's punctuation would break.
      anchorName: `--popover-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
      onOpenChange,
    }),
    [id, onOpenChange],
  );
  return (
    <PopoverContext.Provider value={context}>
      {children}
    </PopoverContext.Provider>
  );
}

export interface PopoverTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Adds a down chevron after the contents, to show that the trigger opens something. */
  indicator?: boolean;
}

/** The button that opens and closes the popover, and that it opens under. */
const PopoverTrigger = React.forwardRef<HTMLButtonElement, PopoverTriggerProps>(
  ({ indicator = false, className, style, children, ...props }, ref) => {
    const { contentId, anchorName } = usePopoverContext('PopoverTrigger');
    return (
      <button
        ref={ref}
        type="button"
        popoverTarget={contentId}
        style={{ anchorName, ...style }}
        // No vertical padding, so a trigger in a table cell is no taller than the badge it holds.
        className={cn(
          'inline-flex cursor-pointer items-center gap-1 rounded-md px-0.5 hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          className,
        )}
        {...props}
      >
        {children}
        {indicator && (
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 -rotate-90 text-muted-foreground"
          />
        )}
      </button>
    );
  },
);
PopoverTrigger.displayName = 'PopoverTrigger';

/** The panel. It sits under the trigger's start edge, or above it when there is no room below. */
const PopoverContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, style, onToggle, ...props }, ref) => {
  const { contentId, anchorName, onOpenChange } =
    usePopoverContext('PopoverContent');
  return (
    <div
      ref={ref}
      id={contentId}
      popover="auto"
      onToggle={(event) => {
        onToggle?.(event);
        onOpenChange?.(event.newState === 'open');
      }}
      style={{
        positionAnchor: anchorName,
        positionArea: 'bottom span-right',
        positionTryFallbacks: 'flip-block',
        ...style,
      }}
      // whitespace-normal: the trigger may sit in a truncating table cell, whose nowrap the
      // panel would otherwise inherit.
      className={cn(
        'inset-auto m-0 mt-1 rounded-lg border border-border bg-card p-3 text-sm whitespace-normal text-card-foreground shadow-lg',
        className,
      )}
      {...props}
    />
  );
});
PopoverContent.displayName = 'PopoverContent';

export { Popover, PopoverContent, PopoverTrigger };
