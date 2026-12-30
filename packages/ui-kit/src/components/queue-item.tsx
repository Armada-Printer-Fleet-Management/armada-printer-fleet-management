import * as React from 'react';

import { AlertIcon } from '../icons/alert-icon';
import { BuildVolumeIcon } from '../icons/build-volume-icon';
import { ClockIcon } from '../icons/clock-icon';
import type { IconProps } from '../icons/create-icon';
import { UserIcon } from '../icons/user-icon';
import { WeightIcon } from '../icons/weight-icon';
import { cn } from '../lib/utils';
import { ActionButton } from './action-button';
import { Badge, BadgeTone } from './badge';
import { FloatingTooltip, useTooltipAnchor } from './floating-tooltip';
import { Skeleton } from './skeleton';

/** How much of each print a queue shows, from one line to a large picture. */
export type QueueItemSize = 'small' | 'medium' | 'large';

export interface QueueItemProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  status: { label: string; tone: BadgeTone };
  submitter: string;
  weight: string;
  printTime: string;
  /** Set when the print's file record is gone, so there is nothing to print. */
  fileMissing?: boolean;
  size?: QueueItemSize;
  /** Each action left out has its button shown disabled. */
  onMessage?: () => void;
  onDetails?: () => void;
  onCancel?: () => void;
}

// Fixed heights in a wide window, so a skeleton takes exactly the room of the row it stands for.
const FRAME: Record<QueueItemSize, string> = {
  small: 'gap-2.5 rounded-lg py-1.5 pr-2 pl-3 lg:h-10',
  medium: 'gap-3 rounded-lg px-3 py-2.5 lg:h-17',
  large: 'gap-4 rounded-xl p-4 lg:h-37',
};

const THUMBNAIL: Record<Exclude<QueueItemSize, 'small'>, string> = {
  medium: 'size-11 rounded-lg',
  large: 'size-28 rounded-lg',
};

const NAME: Record<QueueItemSize, string> = {
  small: 'max-w-90 text-sm',
  medium: 'max-w-90 text-sm',
  large: 'max-w-110 text-lg',
};

const DETAILS: Record<QueueItemSize, string> = {
  small: 'gap-2.5 text-xs text-muted-foreground lg:shrink-0',
  medium: 'gap-x-3.5 text-xs text-muted-foreground',
  large: 'flex-col gap-1.5 text-sm',
};

const ACTIONS: Record<QueueItemSize, string> = {
  small: 'gap-1.5',
  medium: 'gap-1.5',
  large: 'gap-1.5 lg:w-24 lg:flex-col',
};

function Frame({
  size,
  className,
  ref,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  size: QueueItemSize;
  ref?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      data-size={size}
      className={cn(
        'flex items-center border bg-card text-card-foreground max-lg:flex-wrap',
        FRAME[size],
        className,
      )}
      {...props}
    />
  );
}

/** Whether text is cut short, kept up to date as its box changes width. */
function useCutShort(ref: React.RefObject<HTMLElement | null>, text: string) {
  const [cutShort, setCutShort] = React.useState(false);
  React.useLayoutEffect(() => {
    const element = ref.current;
    // jsdom has no ResizeObserver, and lays nothing out to measure.
    if (!element || typeof ResizeObserver === 'undefined') return;
    const measure = () =>
      setCutShort(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, text]);
  return cutShort;
}

function Name({ name, size }: { name: string; size: QueueItemSize }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const cutShort = useCutShort(ref, name);
  const { anchor, anchorProps } = useTooltipAnchor();
  return (
    <>
      <span
        ref={ref}
        // Reached by keyboard only when there is more of the name to read.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip needs focus
        tabIndex={cutShort ? 0 : undefined}
        className={cn(
          'min-w-0 truncate rounded-sm font-semibold',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
          NAME[size],
        )}
        {...anchorProps}
      >
        {name}
      </span>
      {cutShort && anchor && (
        <FloatingTooltip anchor={anchor}>{name}</FloatingTooltip>
      )}
    </>
  );
}

function Detail({
  label,
  value,
  icon: Icon,
  size,
  className,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<IconProps>;
  size: QueueItemSize;
  className: string;
}) {
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1',
        size === 'small' && className,
      )}
    >
      {size !== 'small' && (
        <Icon
          className={cn(
            'text-muted-foreground',
            size === 'large' ? 'size-4.5' : 'size-3.5',
          )}
        />
      )}
      <span className="sr-only">{label}: </span>
      <span className="truncate">{value}</span>
    </span>
  );
}

function Action({
  size,
  className,
  onClick,
  children,
}: {
  size: QueueItemSize;
  className: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <ActionButton
      onClick={onClick}
      className={cn(
        'rounded-md font-semibold hover:bg-secondary-hover hover:text-foreground',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
        size === 'large' ? 'h-8.5 px-3 text-sm' : 'h-6.5 px-2.5 text-xs',
        className,
        'disabled:bg-secondary disabled:text-muted-foreground',
      )}
    >
      {children}
    </ActionButton>
  );
}

/** One print waiting in a queue. */
export const QueueItem = React.forwardRef<HTMLDivElement, QueueItemProps>(
  (
    {
      name,
      status,
      submitter,
      weight,
      printTime,
      fileMissing = false,
      size = 'medium',
      onMessage,
      onDetails,
      onCancel,
      ...props
    },
    ref,
  ) => {
    const details = (
      <div className={cn('flex min-w-0', DETAILS[size])}>
        <Detail
          label="Submitted by"
          value={submitter}
          icon={UserIcon}
          size={size}
          className="lg:w-24"
        />
        <Detail
          label="Weight"
          value={weight}
          icon={WeightIcon}
          size={size}
          className="lg:w-11"
        />
        <Detail
          label="Print time"
          value={printTime}
          icon={ClockIcon}
          size={size}
          className="lg:w-13"
        />
      </div>
    );
    return (
      <Frame ref={ref} size={size} {...props}>
        {size !== 'small' && (
          <span
            className={cn(
              'flex shrink-0 items-center justify-center bg-secondary text-muted-foreground',
              THUMBNAIL[size],
            )}
          >
            <BuildVolumeIcon
              className={size === 'large' ? 'size-11' : 'size-5.5'}
            />
          </span>
        )}
        <div
          className={cn(
            // In a narrow window the actions wrap below, rather than squeezing the name.
            'flex min-w-0 flex-1 flex-col max-lg:basis-60',
            size === 'large' ? 'gap-2' : 'gap-0.5',
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Name name={name} size={size} />
            <Badge tone={status.tone} className="shrink-0">
              {status.label}
            </Badge>
            {fileMissing && (
              <Badge tone={BadgeTone.ERROR} className="shrink-0 gap-1">
                <AlertIcon className="size-3" />
                File missing
              </Badge>
            )}
          </div>
          {size !== 'small' && details}
        </div>
        {size === 'small' && details}
        <div className={cn('flex shrink-0', ACTIONS[size])}>
          <Action
            size={size}
            className="bg-secondary text-secondary-foreground"
            onClick={onMessage}
          >
            Message
          </Action>
          <Action
            size={size}
            className="bg-secondary text-secondary-foreground"
            onClick={onDetails}
          >
            Details
          </Action>
          <Action
            size={size}
            className="bg-error-tint text-error"
            onClick={onCancel}
          >
            Cancel
          </Action>
        </div>
      </Frame>
    );
  },
);
QueueItem.displayName = 'QueueItem';

/** Holds a print's place while it loads. */
export function QueueItemSkeleton({
  size = 'medium',
}: {
  size?: QueueItemSize;
}) {
  return (
    <Frame size={size} aria-hidden="true">
      {size !== 'small' && <Skeleton className={THUMBNAIL[size]} />}
      <div className="flex min-w-0 flex-1 flex-col gap-2 max-lg:basis-60">
        <Skeleton className="h-4 w-1/3" />
        {size !== 'small' && <Skeleton className="h-3 w-1/5" />}
      </div>
      <Skeleton className={cn('w-44', size === 'large' ? 'h-8.5' : 'h-6.5')} />
    </Frame>
  );
}
