import * as React from 'react';
import {
  AlertIcon,
  Dropdown,
  FilterIcon,
  LiveStatus,
  MessagePanel,
  Pagination,
  QueueHeader,
  QueueHeaderSkeleton,
  type QueueItemSize,
  QueueItemSkeleton,
  QueuesIcon,
  QueueTabs,
  type QueueVisibility,
  type RequestFailure,
  requestFailureMessage,
  SegmentedControl,
  SkeletonDelay,
  useSlowLoad,
} from '@armada/ui-kit';

import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  QueuePrints,
} from '../components/QueuePrints';
import { RetryButton } from '../components/RetryButton';
import type { PrinterQueue } from '../gen/queue/v1/printer_queue_pb';
import { listPrinterQueues } from '../ipc/printer-queue';
import { PRINT_FILTERS, type PrintFilter } from '../lib/print-filter';
import { classifyFailure } from '../lib/request-failure';
import { routePaths } from '../routes';

function queueId(queue: PrinterQueue): string {
  return queue.id?.value ?? '';
}

async function loadEveryQueue(): Promise<PrinterQueue[]> {
  const queues: PrinterQueue[] = [];
  let pageToken = '';
  do {
    const response = await listPrinterQueues({ page: { pageToken } });
    queues.push(...response.printerQueues);
    pageToken = response.page?.nextPageToken ?? '';
  } while (pageToken);
  return queues;
}

/** Queues accepting prints first, then A to Z ignoring case. */
function inTabOrder(queues: readonly PrinterQueue[]): PrinterQueue[] {
  return [...queues].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

const REFRESH_MS = 5000;

const SIZES = [
  { value: 'small', label: 'Small', short: 'S' },
  { value: 'medium', label: 'Medium', short: 'M' },
  { value: 'large', label: 'Large', short: 'L' },
] as const;

const CARD =
  'flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-card text-card-foreground';

type Queues =
  | { state: 'loading' }
  | { state: 'failed'; failure: RequestFailure }
  | { state: 'loaded'; queues: PrinterQueue[] };

export function QueuesPage() {
  const [loaded, setLoaded] = React.useState<Queues>({ state: 'loading' });
  const [attempt, setAttempt] = React.useState(0);
  // Counts the times the queues have loaded. The prints load again after each.
  const [refresh, setRefresh] = React.useState(0);
  const [queuesFailing, setQueuesFailing] = React.useState(false);
  const [printsLoaded, setPrintsLoaded] = React.useState(true);
  // When the user last began waiting for something here, so skeletons appear only for slow waits.
  const [waitingSince, setWaitingSince] = React.useState(() => Date.now());
  const [chosenId, setChosenId] = React.useState<string>();
  const [visibility, setVisibility] = React.useState<QueueVisibility>('all');
  // Kept here so they last from queue to queue.
  const [filter, setFilter] = React.useState<PrintFilter>('all');
  const [size, setSize] = React.useState<QueueItemSize>('medium');
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);

  React.useEffect(() => {
    let latest = true;
    let next: number | undefined;

    const load = () =>
      loadEveryQueue()
        .then((queues) => {
          if (!latest) return;
          const ordered = inTabOrder(queues);
          setLoaded({ state: 'loaded', queues: ordered });
          // Remembered, so the open queue stays open when a change moves its tab.
          setChosenId((current) => current ?? ordered.map(queueId)[0]);
          setQueuesFailing(false);
          setRefresh((count) => count + 1);
        })
        .catch((error: unknown) => {
          if (!latest) return;
          setLoaded((current) =>
            current.state === 'loaded'
              ? current
              : { state: 'failed', failure: classifyFailure(error) },
          );
          setQueuesFailing(true);
        })
        .finally(() => {
          // Counted from the end of this one, so a slow server is never asked twice at once.
          if (latest) next = window.setTimeout(() => void load(), REFRESH_MS);
        });

    void load();
    return () => {
      latest = false;
      window.clearTimeout(next);
    };
  }, [attempt]);

  const openQueue = (id: string) => {
    setWaitingSince(Date.now());
    setChosenId(id);
  };

  const changeFilter = (next: PrintFilter) => {
    setWaitingSince(Date.now());
    setFilter(next);
  };

  const retry = () => {
    setWaitingSince(Date.now());
    setLoaded({ state: 'loading' });
    setAttempt(attempt + 1);
  };

  const queues = loaded.state === 'loaded' ? loaded.queues : [];
  const open = queues.find((queue) => queueId(queue) === chosenId) ?? queues[0];
  // With no active queue there is nothing to narrow to, so every queue shows.
  const anyActive = queues.some((queue) => queue.isActive);
  const shownVisibility = anyActive ? visibility : 'all';
  // The open queue keeps its tab while inactive ones are hidden, so it is always clear which
  // queue is on screen.
  const shown = queues.filter(
    (queue) => shownVisibility === 'all' || queue.isActive || queue === open,
  );

  const slow = useSlowLoad(waitingSince);
  const live = !queuesFailing && printsLoaded;

  const toolbar = (
    <div className="flex items-center justify-end gap-2 border-b px-4 py-2">
      <Dropdown
        className="mr-auto"
        label="Filter"
        icon={FilterIcon}
        options={PRINT_FILTERS}
        value={filter}
        onValueChange={changeFilter}
        disabled={!open}
      />
      {open && <LiveStatus live={live} className="mr-1" />}
      <span aria-hidden="true" className="text-xs text-muted-foreground">
        View
      </span>
      <SegmentedControl
        label="View"
        name="queue-item-size"
        size="small"
        options={SIZES}
        value={size}
        onValueChange={setSize}
      />
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="sr-only">{routePaths.queues.label}</h1>
      <QueueTabs
        state={loaded.state}
        queues={shown.map((queue) => ({
          id: queueId(queue),
          name: queue.name,
          accepting: queue.isActive,
        }))}
        selectedId={open && queueId(open)}
        onSelect={openQueue}
        visibility={shownVisibility}
        onVisibilityChange={setVisibility}
        visibilityDisabled={!anyActive}
      />

      {loaded.state === 'loading' && (
        <div className={CARD}>
          <SkeletonDelay since={waitingSince} role="status">
            <span className="sr-only">Loading queues</span>
            <QueueHeaderSkeleton />
          </SkeletonDelay>
          {toolbar}
          <SkeletonDelay
            since={waitingSince}
            className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden px-4 py-1.5 *:shrink-0"
          >
            {Array.from({ length: pageSize }, (_, index) => (
              <QueueItemSkeleton key={index} size={size} />
            ))}
          </SkeletonDelay>
          {/* The same controls the prints come with, so they are already in place. */}
          <Pagination
            className="border-t px-4 py-2"
            numbers={slow ? 'skeleton' : 'hidden'}
            page={1}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZES}
            rangeStart={1}
            rangeEnd={pageSize}
            loadedCount={pageSize}
            hasMore={false}
            hasPrevious={false}
            hasNext={false}
            onPrevious={() => {}}
            onNext={() => {}}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {loaded.state === 'failed' && (
        <div className={CARD}>
          <MessagePanel
            tone="error"
            icon={AlertIcon}
            title="Could not load the queues"
            action={<RetryButton onClick={retry} />}
          >
            {requestFailureMessage(loaded.failure)}
          </MessagePanel>
        </div>
      )}

      {loaded.state === 'loaded' && !open && (
        <div className={CARD}>
          <MessagePanel icon={QueuesIcon} title="No queues yet">
            Prints will show here once a queue has been created.
          </MessagePanel>
        </div>
      )}

      {open && (
        <div role="tabpanel" aria-label={open.name} className={CARD}>
          <QueueHeader
            name={open.name}
            accepting={open.isActive}
            joinCode={open.joinCode}
          />
          {toolbar}
          <QueuePrints
            queueId={queueId(open)}
            queueName={open.name}
            filter={filter}
            onClearFilter={() => changeFilter('all')}
            size={size}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            refresh={refresh}
            outOfDate={!live}
            waitingSince={waitingSince}
            onSettled={setPrintsLoaded}
          />
        </div>
      )}
    </div>
  );
}
