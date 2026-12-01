import * as React from 'react';

import { cn } from '../lib/utils';

export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  firstName: string;
  lastName: string;
}

function initials(firstName: string, lastName: string) {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}

// Decorative: the name is always written beside it, so screen readers skip it.
const Avatar = React.forwardRef<HTMLSpanElement, AvatarProps>(
  ({ firstName, lastName, className, ...props }, ref) => (
    <span
      ref={ref}
      aria-hidden="true"
      className={cn(
        'inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground',
        className,
      )}
      {...props}
    >
      {initials(firstName, lastName)}
    </span>
  ),
);
Avatar.displayName = 'Avatar';

export { Avatar };
