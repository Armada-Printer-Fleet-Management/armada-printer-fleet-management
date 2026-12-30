import * as React from 'react';

import type { IconProps } from '../icons/create-icon';
import { cn } from '../lib/utils';

export interface MessagePanelProps extends React.HTMLAttributes<HTMLDivElement> {
  icon: React.ComponentType<IconProps>;
  title: string;
  /** An error is announced as soon as it appears. */
  tone?: 'neutral' | 'error';
  /** A way forward, such as a Retry button. */
  action?: React.ReactNode;
}

/** Fills an area that has nothing to show, saying why. The children are the explanation. */
export const MessagePanel = React.forwardRef<HTMLDivElement, MessagePanelProps>(
  (
    {
      icon: Icon,
      title,
      tone = 'neutral',
      action,
      className,
      children,
      ...props
    },
    ref,
  ) => (
    <div
      ref={ref}
      role={tone === 'error' ? 'alert' : undefined}
      className={cn(
        'flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'flex size-14 items-center justify-center rounded-full',
          tone === 'error'
            ? 'bg-error-tint text-error'
            : 'bg-secondary text-muted-foreground',
        )}
      >
        <Icon />
      </span>
      <p className="text-lg font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  ),
);
MessagePanel.displayName = 'MessagePanel';
