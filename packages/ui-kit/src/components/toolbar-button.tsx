import * as React from 'react';

import type { IconProps } from '../icons/create-icon';
import { cn } from '../lib/utils';
import { Tooltip, type TooltipSide } from './tooltip';

export interface ToolbarButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /** The accessible name, also shown as the tooltip. */
  label: string;
  icon: React.ComponentType<IconProps>;
  /** Makes the button a toggle that shows when it is on. Leave unset for a plain action. */
  pressed?: boolean;
  tooltipSide?: TooltipSide;
}

/** A 40 px icon button for a tool group, such as a 3D view's toolbar. */
const ToolbarButton = React.forwardRef<HTMLButtonElement, ToolbarButtonProps>(
  (
    {
      label,
      icon: Icon,
      pressed,
      tooltipSide = 'top',
      className,
      type = 'button',
      ...props
    },
    ref,
  ) => (
    <Tooltip label={label} side={tooltipSide}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          'flex size-10 items-center justify-center rounded-md text-foreground',
          'enabled:cursor-pointer enabled:hover:bg-secondary-hover',
          'aria-pressed:bg-secondary aria-pressed:text-primary',
          'aria-expanded:bg-secondary aria-expanded:text-primary',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        <Icon className="size-5" />
      </button>
    </Tooltip>
  ),
);
ToolbarButton.displayName = 'ToolbarButton';

export interface ToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The group's accessible name, such as "View tools". */
  label: string;
}

/** Groups toolbar buttons on one card. */
const Toolbar = React.forwardRef<HTMLDivElement, ToolbarProps>(
  ({ label, className, ...props }, ref) => (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex gap-1 rounded-lg border border-border bg-card p-1 shadow-sm',
        className,
      )}
      {...props}
    />
  ),
);
Toolbar.displayName = 'Toolbar';

export { Toolbar, ToolbarButton };
