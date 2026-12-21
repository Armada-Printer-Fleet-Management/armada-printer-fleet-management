import { cn } from '@armada/ui-kit';

const BASE =
  'inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const VARIANT = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
  secondary:
    'border border-border bg-card text-foreground hover:bg-secondary-hover',
} as const;

export type SlicerButtonVariant = keyof typeof VARIANT;

/** The slicer pages' button look, for buttons and for links that act as buttons. */
export function slicerButtonClass(
  variant: SlicerButtonVariant = 'secondary',
  className?: string,
) {
  return cn(BASE, VARIANT[variant], className);
}
