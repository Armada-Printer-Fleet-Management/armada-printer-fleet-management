import { Badge, ImageIcon, Skeleton } from '@armada/ui-kit';
import type { ReactNode } from 'react';

import { statusLook } from '../lib/print-job-status';
import type { PrintJobRow } from '../lib/print-jobs';

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
};

function shortDate(date: Date | undefined): string {
  return date ? date.toLocaleString(undefined, DATE_FORMAT) : 'Unknown';
}

// One frame for the card and its skeleton, so the two cannot drift apart.
function CardFrame({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-lg border border-border bg-background p-4">
      <div className="flex size-16 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
        <ImageIcon />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </li>
  );
}

const TITLE_ROW = 'flex flex-wrap items-center justify-between gap-2';
const DETAIL = 'text-sm leading-5 text-muted-foreground';

export function PrintJobCard({ job }: { job: PrintJobRow }) {
  const look = statusLook(job.status);
  return (
    <CardFrame>
      <div className={TITLE_ROW}>
        <h3 className="min-w-0 truncate text-base leading-6 font-semibold">
          {job.filename ?? 'No file uploaded'}
        </h3>
        <Badge tone={look.tone}>{look.label}</Badge>
      </div>
      <p className={DETAIL}>Submitted {shortDate(job.createdAt)}</p>
      <p className={DETAIL}>Updated {shortDate(job.updatedAt)}</p>
      {job.reason && <p className="text-sm leading-5">Reason: {job.reason}</p>}
    </CardFrame>
  );
}

export function PrintJobCardSkeleton() {
  return (
    <CardFrame>
      <div className={TITLE_ROW}>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
    </CardFrame>
  );
}
