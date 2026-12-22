import * as React from 'react';

import { cn } from '../lib/utils';

export interface PopoverTriggerProps {
  ref: React.Ref<HTMLButtonElement>;
  'aria-expanded': boolean;
  'aria-controls': string;
  onClick: () => void;
}

export interface PopoverProps {
  /** Renders the button that opens and closes the panel, given the props that wire it up. */
  trigger: (props: PopoverTriggerProps) => React.ReactNode;
  /** The panel's accessible name, such as "View options". */
  label: string;
  /** Which edge of the trigger the panel lines up with. */
  align?: 'start' | 'end';
  className?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

const ALIGN_CLASSES = { start: 'left-0', end: 'right-0' } as const;

/**
 * A panel that opens below its trigger button, for a few settings that need not stay on screen.
 * Not modal: Escape or a click outside closes it, and Escape returns focus to the trigger.
 */
export function Popover({
  trigger,
  label,
  align = 'start',
  className,
  panelClassName,
  children,
}: PopoverProps) {
  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();
  const root = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      if (root.current?.contains(document.activeElement)) {
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={root} className={cn('relative inline-block', className)}>
      {trigger({
        ref: button,
        'aria-expanded': open,
        'aria-controls': panelId,
        onClick: () => setOpen((current) => !current),
      })}
      <div
        id={panelId}
        role="group"
        aria-label={label}
        hidden={!open}
        className={cn(
          'absolute top-full z-20 mt-1 min-w-56 rounded-lg border border-border bg-card p-2 shadow-sm',
          ALIGN_CLASSES[align],
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
