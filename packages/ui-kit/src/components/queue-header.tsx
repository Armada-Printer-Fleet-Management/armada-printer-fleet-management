import * as React from 'react';

import { AcceptingIcon } from '../icons/accepting-icon';
import { CheckIcon } from '../icons/check-icon';
import { CopyIcon } from '../icons/copy-icon';
import { NotAcceptingIcon } from '../icons/not-accepting-icon';
import { cn } from '../lib/utils';
import { Skeleton } from './skeleton';
import { TOOLTIP_BUBBLE } from './tooltip';

const BAR = 'flex min-h-16 flex-wrap items-center gap-2 px-5 py-3';

const COPIED_MS = 2000;

/** A queue's join code, with a button that copies it and says how that went. */
function JoinCode({ code }: { code: string }) {
  // An object, so copying again starts the time over.
  const [outcome, setOutcome] = React.useState<{ copied: boolean }>();
  const copied = outcome?.copied === true;
  const failed = outcome?.copied === false;

  React.useEffect(() => {
    if (!outcome?.copied) return;
    const timer = setTimeout(() => setOutcome(undefined), COPIED_MS);
    return () => clearTimeout(timer);
  }, [outcome]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setOutcome({ copied: true });
    } catch {
      setOutcome({ copied: false });
    }
  };

  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <span className="relative flex h-7 shrink-0 items-center gap-2 rounded-md bg-primary-hover pr-0.5 pl-2.5 text-xs">
      <span>Join code</span>
      <span
        data-code={code}
        // An unseen copy of the code holds the width while Copied stands in for it.
        className="font-mono text-sm font-semibold tracking-wide after:invisible after:block after:h-0 after:overflow-hidden after:content-[attr(data-code)]"
      >
        {!copied && <span className="select-all">{code}</span>}
        {/* Always here, since screen readers only announce changes to what is already present. */}
        <span role="status" className="font-sans tracking-normal">
          {copied && 'Copied'}
        </span>
      </span>
      <button
        type="button"
        aria-label="Copy join code"
        onClick={() => void copy()}
        // The advice stays until the user moves on from the button.
        onBlur={() => {
          if (failed) setOutcome(undefined);
        }}
        className="flex size-6 cursor-pointer items-center justify-center rounded-sm hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-foreground"
      >
        <Icon className="size-3.5" />
      </button>
      {failed && (
        <span
          role="alert"
          className={cn(TOOLTIP_BUBBLE, 'absolute top-full left-0 mt-2')}
        >
          Could not copy. Select the code and copy it by hand.
        </span>
      )}
    </span>
  );
}

export interface QueueHeaderProps extends React.HTMLAttributes<HTMLElement> {
  name: string;
  accepting: boolean;
  /** Left out for a queue nobody joins by code. */
  joinCode?: string;
}

/** Names the open queue, and says whether it accepts prints and how to join it. */
export const QueueHeader = React.forwardRef<HTMLElement, QueueHeaderProps>(
  ({ name, accepting, joinCode, className, ...props }, ref) => {
    const Icon = accepting ? AcceptingIcon : NotAcceptingIcon;
    return (
      <header
        ref={ref}
        className={cn(BAR, 'bg-primary text-primary-foreground', className)}
        {...props}
      >
        <h2 className="mr-1 min-w-0 truncate text-xl font-semibold">{name}</h2>
        <span className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-card px-2.5 text-xs font-semibold text-card-foreground">
          <Icon
            className={cn(
              'size-3.5',
              accepting ? 'text-success' : 'text-muted-foreground',
            )}
          />
          {accepting ? 'Accepting' : 'Not accepting'}
        </span>
        {/* Keyed, so a message about one queue's code never shows on another's. */}
        {joinCode && <JoinCode key={`${name}/${joinCode}`} code={joinCode} />}
      </header>
    );
  },
);
QueueHeader.displayName = 'QueueHeader';

/** Holds the header's place while the queues load. */
export function QueueHeaderSkeleton() {
  return (
    <div aria-hidden="true" className={cn(BAR, 'border-b')}>
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-7 w-44" />
    </div>
  );
}
