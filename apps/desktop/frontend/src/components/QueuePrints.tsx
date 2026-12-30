import * as React from 'react';
import {
  AlertIcon,
  BadgeTone,
  FilterIcon,
  InboxIcon,
  MessagePanel,
  Pagination,
  QueueItem,
  QueueItemSkeleton,
  type QueueItemProps,
  type QueueItemSize,
  type RequestFailure,
  requestFailureMessage,
  useSlowLoad,
  WarningBanner,
} from '@armada/ui-kit';

import { PrintJobStatus } from '../gen/print_job/v1/print_job_pb';
import { listFiles } from '../ipc/file';
import { listPrintJobs } from '../ipc/print-job';
import {
  FILTER_STATUSES,
  FILTERED_PRINTS,
  type PrintFilter,
} from '../lib/print-filter';
import { classifyFailure } from '../lib/request-failure';
import { RetryButton } from './RetryButton';

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

/** The most rows the server gives at once. */
const SERVER_PAGE_LIMIT = 100;

const UNKNOWN = 'N/A';

const UNEXPECTED_STATUS = { label: 'Unknown', tone: BadgeTone.ERROR };

const STATUSES: Partial<Record<PrintJobStatus, QueueItemProps['status']>> = {
  [PrintJobStatus.SUBMITTED]: { label: 'Submitted', tone: BadgeTone.NEUTRAL },
  [PrintJobStatus.UNDER_REVIEW]: {
    label: 'Pending approval',
    tone: BadgeTone.WARNING,
  },
  [PrintJobStatus.APPROVED]: { label: 'Approved', tone: BadgeTone.SUCCESS },
};

interface Print {
  id: string;
  status: PrintJobStatus;
  /** Unset when the print's file record is missing. */
  filename: string | undefined;
}

interface PrintPage {
  page: number;
  prints: Print[];
  hasNext: boolean;
}

/**
 * Loads a page by its position in the queue as it is now. The server only knows how to start after
 * a given print, so the rows before the page are stepped over first. When the queue has become too
 * short to have this page, its last page is loaded instead.
 */
async function loadPage(
  queueId: string,
  filter: PrintFilter,
  pageSize: number,
  page: number,
): Promise<PrintPage> {
  const list = (size: number, pageToken: string) =>
    listPrintJobs({
      printerQueueId: { value: queueId },
      statuses: FILTER_STATUSES[filter],
      page: { pageSize: size, pageToken },
    });

  const before = (page - 1) * pageSize;
  let passed = 0;
  let pageToken = '';
  while (passed < before) {
    const response = await list(
      Math.min(before - passed, SERVER_PAGE_LIMIT),
      pageToken,
    );
    passed += response.printJobs.length;
    pageToken = response.page?.nextPageToken ?? '';
    if (!pageToken) {
      const last = Math.max(Math.ceil(passed / pageSize), 1);
      return loadPage(queueId, filter, pageSize, Math.min(last, page - 1));
    }
  }

  const response = await list(pageSize, pageToken);
  const fileIds = response.printJobs.flatMap((job) => job.fileId ?? []);
  const files = fileIds.length > 0 ? (await listFiles({ fileIds })).files : [];
  const filenames = new Map(
    files.map((file) => [file.id?.value, file.filename]),
  );
  return {
    page,
    prints: response.printJobs.map((job) => ({
      id: job.id?.value ?? '',
      status: job.status,
      filename: job.fileId && filenames.get(job.fileId.value),
    })),
    hasNext: !!response.page?.nextPageToken,
  };
}

// What a load ended with, and the view it was for, so it is never shown as another's.
type Result = { view: string } & (
  | ({ kind: 'loaded'; queueId: string; pageSize: number } & PrintPage)
  | { kind: 'failed'; failure: RequestFailure }
);

export interface QueuePrintsProps {
  queueId: string;
  queueName: string;
  filter: PrintFilter;
  onClearFilter: () => void;
  size: QueueItemSize;
  pageSize: number;
  onPageSizeChange: (pageSize: number) => void;
  /** Changing this loads the page again, keeping the rows on screen meanwhile. */
  refresh: number;
  /** The rows may not match the server, because updates are failing. */
  outOfDate: boolean;
  /** When the user began waiting for these prints, from Date.now(). */
  waitingSince: number;
  /** Told how each load ended. Must stay the same function from render to render. */
  onSettled: (succeeded: boolean) => void;
}

/** One queue's waiting prints, a page at a time. The paging controls stay put while it changes
 * queue, filter or page. */
export function QueuePrints({
  queueId,
  queueName,
  filter,
  onClearFilter,
  size,
  pageSize,
  onPageSizeChange,
  refresh,
  outOfDate,
  waitingSince,
  onSettled,
}: QueuePrintsProps) {
  const scope = `${queueId}/${filter}`;
  // The page turned to, which only holds for the queue and filter it was turned in.
  const [turned, setTurned] = React.useState({ scope, page: 1 });
  const page = turned.scope === scope ? turned.page : 1;
  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<Result>();
  const [turnedAt, setTurnedAt] = React.useState(waitingSince);
  const slow = useSlowLoad(Math.max(waitingSince, turnedAt));
  const running = React.useRef<{ view: string }>(undefined);

  const view = `${scope}/${attempt}/${pageSize}/${page}`;

  React.useEffect(() => {
    // A slow load is left to finish, rather than starting another over it.
    if (running.current?.view === view) return;
    const load = { view };
    running.current = load;
    loadPage(queueId, filter, pageSize, page)
      .then((loaded) => {
        if (running.current !== load) return;
        running.current = undefined;
        setTurned({ scope, page: loaded.page });
        setResult({
          kind: 'loaded',
          view: `${scope}/${attempt}/${pageSize}/${loaded.page}`,
          queueId,
          pageSize,
          ...loaded,
        });
        onSettled(true);
      })
      .catch((error: unknown) => {
        if (running.current !== load) return;
        running.current = undefined;
        setResult((current) =>
          current?.view === view && current.kind === 'loaded'
            ? current
            : { kind: 'failed', view, failure: classifyFailure(error) },
        );
        onSettled(false);
      });
  }, [
    queueId,
    filter,
    pageSize,
    page,
    scope,
    attempt,
    view,
    refresh,
    onSettled,
  ]);

  // Whatever is still loading when this closes is ignored.
  React.useEffect(
    () => () => {
      running.current = undefined;
    },
    [],
  );

  const turnTo = (next: number) => {
    setTurnedAt(Date.now());
    setTurned({ scope, page: next });
  };

  const loading = result?.view !== view;

  if (!loading && result.kind === 'failed') {
    return (
      <MessagePanel
        tone="error"
        icon={AlertIcon}
        title={`Could not load the prints in ${queueName}`}
        action={
          <RetryButton
            onClick={() => {
              setTurnedAt(Date.now());
              setAttempt(attempt + 1);
            }}
          />
        }
      >
        {requestFailureMessage(result.failure)}
      </MessagePanel>
    );
  }

  // While another page loads, the paging controls keep describing the last one.
  const last =
    result?.kind === 'loaded' && result.prints.length > 0 ? result : undefined;
  const showSkeleton = loading && slow;
  // The last rows stay until the next arrive, unless that is slow or they are another queue's.
  const rows = !showSkeleton && last?.queueId === queueId ? last : undefined;

  const banner = outOfDate && (rows ?? !loading) && (
    <WarningBanner className="mx-4 mt-1.5">
      These prints may be out of date. The last update failed, and we’ll keep
      trying every 5 seconds.
    </WarningBanner>
  );

  if (!loading && result.kind === 'loaded' && result.prints.length === 0) {
    if (filter !== 'all') {
      return (
        <>
          {banner}
          <MessagePanel
            icon={FilterIcon}
            title={`No ${FILTERED_PRINTS[filter]}`}
            action={
              <button
                type="button"
                onClick={onClearFilter}
                className="mt-2 cursor-pointer rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Show all statuses
              </button>
            }
          >
            There are no {FILTERED_PRINTS[filter]} in {queueName}.
          </MessagePanel>
        </>
      );
    }
    return (
      <>
        {banner}
        <MessagePanel icon={InboxIcon} title="No prints waiting">
          New prints for {queueName} will appear here as users submit them.
        </MessagePanel>
      </>
    );
  }

  const before = last ? (last.page - 1) * last.pageSize : 0;
  const end = before + (last?.prints.length ?? pageSize);

  return (
    <>
      {banner}
      {/* Relative, so the rows' screen reader labels scroll with them and never stretch the page. */}
      <div
        // Keyed by what it shows, so each page starts scrolled to its top.
        key={showSkeleton ? 'loading' : rows?.view}
        className="relative min-h-0 flex-1 overflow-y-auto px-4 py-1.5"
      >
        {showSkeleton && (
          <div role="status" className="flex flex-col gap-1.5">
            <span className="sr-only">Loading prints</span>
            {Array.from({ length: pageSize }, (_, index) => (
              <QueueItemSkeleton key={index} size={size} />
            ))}
          </div>
        )}
        {rows && (
          <ul
            aria-label={`Prints in ${queueName}`}
            aria-busy={loading}
            className="flex flex-col gap-1.5"
          >
            {rows.prints.map((print) => (
              <li key={print.id}>
                <QueueItem
                  size={size}
                  name={print.filename ?? 'Unknown file'}
                  fileMissing={print.filename === undefined}
                  status={STATUSES[print.status] ?? UNEXPECTED_STATUS}
                  submitter={UNKNOWN}
                  weight={UNKNOWN}
                  printTime={UNKNOWN}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <Pagination
        className="border-t px-4 py-2"
        numbers={showSkeleton ? 'skeleton' : last ? 'shown' : 'hidden'}
        page={last?.page ?? 1}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZES}
        rangeStart={before + 1}
        rangeEnd={end}
        loadedCount={end}
        hasMore={last?.hasNext ?? false}
        hasPrevious={before > 0}
        hasNext={last?.hasNext ?? false}
        // Disabled only once a load is slow, so a quick one does not fade them. Until then a press
        // is ignored.
        onPrevious={() => {
          if (!loading) turnTo(page - 1);
        }}
        onNext={() => {
          if (!loading) turnTo(page + 1);
        }}
        onPageSizeChange={(next) => {
          turnTo(1);
          onPageSizeChange(next);
        }}
      />
    </>
  );
}
