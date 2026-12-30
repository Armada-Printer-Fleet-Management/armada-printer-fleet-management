import * as React from 'react';

import { AcceptingIcon } from '../icons/accepting-icon';
import { AlertIcon } from '../icons/alert-icon';
import { NotAcceptingIcon } from '../icons/not-accepting-icon';
import { PlusIcon } from '../icons/plus-icon';
import { cn } from '../lib/utils';
import { SegmentedControl } from './segmented-control';
import { FloatingTooltip, useTooltipAnchor } from './floating-tooltip';
import { ActionButton } from './action-button';
import { Badge, BadgeTone } from './badge';
import { Skeleton } from './skeleton';
import { SkeletonDelay } from './skeleton-delay';
import { Tooltip } from './tooltip';

/** One queue on the tab bar. */
export interface QueueTab {
  id: string;
  name: string;
  /** Whether the queue accepts new prints. */
  accepting: boolean;
}

/** Which queues have a tab: every one, or only those accepting prints. */
export type QueueVisibility = 'all' | 'active';

export interface QueueTabsProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'onSelect'
> {
  /** The tabs, in the order to show them. */
  queues: readonly QueueTab[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  visibility: QueueVisibility;
  onVisibilityChange: (visibility: QueueVisibility) => void;
  /** Set when no queue accepts prints, since "Active" would then show nothing. */
  visibilityDisabled?: boolean;
  /** Whether the queues are here to show. While they are not, the toggle is disabled. */
  state?: 'loading' | 'failed' | 'loaded';
  /** Left out, the New queue button is shown disabled. */
  onNewQueue?: () => void;
}

const VISIBILITY_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
] as const;

// Varied widths keep the placeholders from reading as one block.
const SKELETON_WIDTHS = ['w-28', 'w-24', 'w-36', 'w-28', 'w-32'];

// Drawn thin and without arrow buttons. Browsers that cannot style one get their own thin one.
const SCROLLBAR = [
  '[scrollbar-color:var(--color-muted-foreground)_transparent] [scrollbar-width:thin]',
  'supports-[selector(::-webkit-scrollbar)]:[scrollbar-color:auto]',
  'supports-[selector(::-webkit-scrollbar)]:[scrollbar-width:auto]',
  '[&::-webkit-scrollbar]:h-1.5',
  '[&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full',
  '[&::-webkit-scrollbar-thumb]:bg-muted-foreground',
];

function status(queue: QueueTab): string {
  return queue.accepting ? 'accepting prints' : 'not accepting prints';
}

/** The tab an arrow key, Home or End moves to, wrapping round at the ends. */
function nextTab(
  key: string,
  tabs: readonly HTMLElement[],
  current: number,
): HTMLElement | undefined {
  switch (key) {
    case 'ArrowRight':
      return tabs[(current + 1) % tabs.length];
    case 'ArrowLeft':
      return tabs.at(current - 1);
    case 'Home':
      return tabs[0];
    case 'End':
      return tabs.at(-1);
    default:
      return undefined;
  }
}

function Divider() {
  return (
    <span aria-hidden="true" className="mt-2 h-6.5 w-px shrink-0 bg-border" />
  );
}

/**
 * The queues as tabs on one line, which scrolls when they do not all fit. Arrow keys only move
 * focus and Enter opens a queue, so passing along the tabs does not load each one.
 */
export const QueueTabs = React.forwardRef<HTMLDivElement, QueueTabsProps>(
  (
    {
      queues,
      selectedId,
      onSelect,
      visibility,
      onVisibilityChange,
      visibilityDisabled = false,
      state = 'loaded',
      onNewQueue,
      className,
      ...props
    },
    ref,
  ) => {
    const toggleName = React.useId();
    const barRef = React.useRef<HTMLDivElement>(null);
    const { anchor, anchorProps } = useTooltipAnchor();
    const describedQueue = queues.find(
      (queue) => queue.id === anchor?.dataset.queueId,
    );
    const hasTabs = state === 'loaded' && queues.length > 0;

    // An ordinary wheel only turns up and down, so it is turned sideways while the tabs overflow.
    // Added by hand because React's own wheel listener cannot stop the page scrolling too.
    React.useEffect(() => {
      const bar = barRef.current;
      if (!bar) return;
      const scrollSideways = (event: WheelEvent) => {
        const overflows = bar.scrollWidth > bar.clientWidth;
        const vertical = Math.abs(event.deltaY) > Math.abs(event.deltaX);
        // Ctrl and the wheel zoom.
        if (!overflows || !vertical || event.ctrlKey) return;
        event.preventDefault();
        bar.scrollLeft += event.deltaY;
      };
      bar.addEventListener('wheel', scrollSideways, { passive: false });
      return () => bar.removeEventListener('wheel', scrollSideways);
    }, [hasTabs]);

    const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
      const tabs = [
        ...event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]'),
      ];
      const current = tabs.findIndex((tab) => tab === event.target);
      const next = nextTab(event.key, tabs, current);
      if (!next) return;
      event.preventDefault();
      next.focus();
      // Focus alone leaves a tab that is partly in view cut off.
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    const selectedShown = queues.some((queue) => queue.id === selectedId);

    return (
      <div
        ref={ref}
        className={cn('flex min-w-0 flex-col gap-1', className)}
        {...props}
      >
        {/* The toggle carries this as its accessible name. */}
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          Show queues
        </span>
        <div className="flex min-w-0 items-start gap-2">
          <Tooltip
            label={
              visibilityDisabled && hasTabs
                ? 'No queues are accepting prints'
                : 'Show every queue, or only those accepting prints'
            }
            side="bottom-start"
            className="mt-1 shrink-0"
          >
            <SegmentedControl
              label="Show queues"
              name={toggleName}
              size="small"
              options={VISIBILITY_OPTIONS}
              value={visibility}
              onValueChange={onVisibilityChange}
              disabled={visibilityDisabled || !hasTabs}
            />
          </Tooltip>
          <Divider />
          {/* A fixed height in every state holds room for the scrollbar, so nothing moves when the
              queues or the scrollbar appear. The padding keeps the focus ring from being cut off. */}
          {!hasTabs && (
            <div className="flex h-12 min-w-0 gap-2 overflow-hidden p-1">
              {state === 'loading' && (
                <SkeletonDelay className="flex gap-2">
                  {SKELETON_WIDTHS.map((width, index) => (
                    <Skeleton
                      key={index}
                      className={cn('h-8.5 shrink-0 rounded-full', width)}
                    />
                  ))}
                </SkeletonDelay>
              )}
              {state === 'failed' && (
                <Badge tone={BadgeTone.ERROR} className="h-8.5 gap-1.5 px-3">
                  <AlertIcon className="size-3.5" />
                  Queues unavailable
                </Badge>
              )}
              {state === 'loaded' && (
                <span className="flex h-8.5 items-center text-xs font-medium text-muted-foreground">
                  No queues
                </span>
              )}
            </div>
          )}
          {hasTabs && (
            <div
              ref={barRef}
              role="tablist"
              aria-label="Queues"
              tabIndex={-1}
              className={cn(
                'flex h-12 min-w-0 items-start gap-2 overflow-x-auto overflow-y-hidden p-1',
                SCROLLBAR,
              )}
              onKeyDown={moveFocus}
            >
              {queues.map((queue, index) => {
                const selected = queue.id === selectedId;
                const Icon = queue.accepting ? AcceptingIcon : NotAcceptingIcon;
                return (
                  <button
                    key={queue.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`${queue.name}, ${status(queue)}`}
                    data-queue-id={queue.id}
                    // One stop for the Tab key; arrow keys reach the rest.
                    tabIndex={
                      selected || (!selectedShown && index === 0) ? 0 : -1
                    }
                    onClick={() => onSelect(queue.id)}
                    {...anchorProps}
                    className={cn(
                      'flex h-8.5 min-w-24 shrink-0 scroll-mx-2 cursor-pointer items-center justify-center gap-1.5 rounded-full border pr-3.5 pl-2.5 text-xs font-semibold',
                      'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover'
                        : 'bg-card text-muted-foreground hover:bg-secondary-hover hover:text-foreground',
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-3.5 rounded-full',
                        selected && 'bg-card',
                        queue.accepting
                          ? 'text-success'
                          : 'text-muted-foreground',
                      )}
                    />
                    <span className="max-w-30 truncate">{queue.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          <Divider />
          <ActionButton
            onClick={onNewQueue}
            className={cn(
              'mt-1 flex h-8.5 items-center gap-1.5 rounded-full border border-primary bg-card px-3 text-xs font-semibold text-primary hover:bg-secondary',
              'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              'disabled:border-border disabled:bg-secondary disabled:text-muted-foreground',
            )}
          >
            <PlusIcon className="size-3.5" />
            New queue
          </ActionButton>
        </div>
        {anchor && describedQueue && (
          <FloatingTooltip anchor={anchor}>
            {`${describedQueue.name}: ${status(describedQueue)}`}
          </FloatingTooltip>
        )}
      </div>
    );
  },
);
QueueTabs.displayName = 'QueueTabs';
