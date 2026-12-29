import * as React from 'react';

import { cn } from '../lib/utils';

export enum ButtonVariant {
  PRIMARY = 'primary',
  SECONDARY = 'secondary',
}

const variantClasses: Record<ButtonVariant, string> = {
  [ButtonVariant.PRIMARY]:
    'bg-primary text-primary-foreground enabled:hover:bg-primary-hover',
  [ButtonVariant.SECONDARY]:
    'border border-border bg-background text-foreground enabled:hover:bg-secondary-hover',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

/**
 * A text button. The primary variant is for the one main action in a view. Its type is "button"
 * unless set, so it submits a form only when asked to.
 */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant = ButtonVariant.PRIMARY, type = 'button', className, ...props },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'w-fit rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { Button };
