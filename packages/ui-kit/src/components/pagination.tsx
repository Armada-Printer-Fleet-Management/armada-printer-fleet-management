import * as React from 'react';

import { cn } from '../lib/utils';
import { Skeleton } from './skeleton';

export interface PaginationProps extends React.HTMLAttributes<HTMLElement> {
  /** 1-based. */
  page: number;
  pageSize: number;
  pageSizeOptions: readonly number[];
  /** 1-based index of the first row shown, and of the last. */
  rangeStart: number;
  rangeEnd: number;
  loadedCount: number;
  /** More rows exist than are loaded, so the count is a lower bound. */
  hasMore: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  /** A page is loading: the controls wait for it. */
  busy?: boolean;
  /**
   * Hides the page's numbers, or puts skeletons over them, while they are not known. Skeletons are
   * for a slow load, so Previous and Next are disabled under them; hidden numbers leave them be.
   */
  numbers?: 'shown' | 'hidden' | 'skeleton';
  onPrevious: () => void;
  onNext: () => void;
  onPageSizeChange: (pageSize: number) => void;
}

const BUTTON_CLASS =
  'inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground enabled:hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50';

/** Text that keeps its room while it is hidden or under a skeleton. */
function waiting(text: string, numbers: 'hidden' | 'skeleton') {
  return (
    <div className="relative inline-block">
      <span className="invisible" aria-hidden="true">
        {text}
      </span>
      {numbers === 'skeleton' && <Skeleton className="absolute inset-0" />}
    </div>
  );
}

const Pagination = React.forwardRef<HTMLElement, PaginationProps>(
  (
    {
      className,
      page,
      pageSize,
      pageSizeOptions,
      rangeStart,
      rangeEnd,
      loadedCount,
      hasMore,
      hasPrevious,
      hasNext,
      busy = false,
      numbers = 'shown',
      onPrevious,
      onNext,
      onPageSizeChange,
      ...props
    },
    ref,
  ) => {
    const sizeId = React.useId();
    const blocked = busy || numbers === 'skeleton';
    const range = `${rangeStart}–${rangeEnd} of ${loadedCount}${hasMore ? '+' : ''}`;
    return (
      <nav
        ref={ref}
        aria-label="Pagination"
        aria-busy={busy || numbers !== 'shown'}
        className={cn(
          'flex flex-wrap items-center justify-between gap-4 text-sm',
          className,
        )}
        {...props}
      >
        <div className="flex items-center gap-2">
          <label htmlFor={sizeId}>Rows per page</label>
          <select
            id={sizeId}
            value={pageSize}
            disabled={busy}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-9 rounded-lg border border-input bg-card px-2 text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div className="text-muted-foreground">
          Showing {numbers === 'shown' ? range : waiting(range, numbers)}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={BUTTON_CLASS}
            disabled={blocked || !hasPrevious}
            onClick={onPrevious}
          >
            Previous
          </button>
          <div aria-current="page">
            Page {numbers === 'shown' ? page : waiting(String(page), numbers)}
          </div>
          <button
            type="button"
            className={BUTTON_CLASS}
            disabled={blocked || !hasNext}
            onClick={onNext}
          >
            Next
          </button>
        </div>
      </nav>
    );
  },
);
Pagination.displayName = 'Pagination';

export { Pagination };
