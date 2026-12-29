import { requestFailure } from '@armada/api-client';
import {
  Card,
  Pagination,
  SegmentedControl,
  SignInControls,
  cn,
  requestFailureMessage,
} from '@armada/ui-kit';
import { useState } from 'react';
import { useOutletContext } from 'react-router';

import { PrintJobCard, PrintJobCardSkeleton } from '../components/PrintJobCard';
import { useSession } from '../lib/session-context';
import type { PrintJobTab } from '../lib/print-job-status';
import { useMyPrintJobs } from '../lib/print-jobs';
import { routePaths } from '../routes';

/** What AppLayout hands its pages. */
export interface LayoutContext {
  openNewPrint: () => void;
}

const TABS = [
  { value: 'active', label: 'Active' },
  { value: 'history', label: 'History' },
] as const;

const EMPTY: Record<PrintJobTab, string> = {
  active: 'You have no prints in progress.',
  history: 'You have no finished prints yet.',
};

const PAGE_SIZES = [10, 20, 50] as const;
const DEFAULT_PAGE_SIZE = 10;

const BUTTON =
  'min-h-10 w-fit rounded-lg px-4 font-semibold enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY = 'bg-primary text-primary-foreground enabled:hover:opacity-90';
const SECONDARY =
  'border border-border enabled:hover:border-primary enabled:hover:text-primary';

export function MyPrintsPage() {
  const { session: user, loading: authLoading, signIn } = useSession();
  const layout = useOutletContext<LayoutContext | undefined>();
  const [tab, setTab] = useState<PrintJobTab>('active');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const query = useMyPrintJobs(tab, pageSize);

  if (!authLoading && !user) {
    return (
      <PageFrame>
        <p>Sign in to see your prints.</p>
        <SignInControls status="idle" onSignIn={() => void signIn()} />
      </PageFrame>
    );
  }

  const pages = query.data?.pages ?? [];
  const loadedCount = pages.reduce((sum, each) => sum + each.rows.length, 0);
  // A refresh can leave fewer pages, as jobs move between tabs: show the last one with jobs.
  const pagesWithJobs = pages.filter((each) => each.rows.length > 0).length;
  const shownPage = Math.max(1, Math.min(page, pagesWithJobs));
  const rows = pages[shownPage - 1]?.rows ?? [];
  const firstLoad = query.data === undefined;
  const loading = firstLoad && !query.isError;
  const failure = query.isError ? requestFailure(query.error) : undefined;
  const rangeStart = (shownPage - 1) * pageSize + 1;

  const showTab = (next: PrintJobTab) => {
    setTab(next);
    setPage(1);
  };
  const showSize = (next: number) => {
    setPageSize(next);
    setPage(1);
  };
  const loadNext = () => {
    void query.fetchNextPage().then((result) => {
      if (!result.isError) setPage(pages.length + 1);
    });
  };
  const showNext = () => {
    if (pages.length > shownPage) setPage(shownPage + 1);
    else loadNext();
  };
  const retry = () => {
    if (query.isFetchNextPageError) loadNext();
    else void query.refetch();
  };

  return (
    <PageFrame>
      <SegmentedControl
        label="Which prints"
        name="print-job-tab"
        options={TABS}
        value={tab}
        onValueChange={showTab}
      />

      {failure && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-error">
            {requestFailureMessage(failure)}
          </p>
          <button
            type="button"
            className={cn(BUTTON, SECONDARY)}
            disabled={query.isFetching}
            onClick={retry}
          >
            {query.isFetching ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {loading && (
        <ul aria-busy="true" aria-label="Loading prints" className="grid gap-3">
          {Array.from({ length: pageSize }, (_, index) => (
            <PrintJobCardSkeleton key={index} />
          ))}
        </ul>
      )}

      {!firstLoad && rows.length === 0 && (
        <div className="flex flex-col gap-3">
          <p>{EMPTY[tab]}</p>
          {tab === 'active' && layout && (
            <button
              type="button"
              className={cn(BUTTON, PRIMARY)}
              onClick={layout.openNewPrint}
            >
              New print
            </button>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <ul className="grid gap-3">
          {rows.map((job) => (
            <PrintJobCard key={job.id} job={job} />
          ))}
        </ul>
      )}

      {(loading || rows.length > 0) && (
        <Pagination
          // Holds its place during the first load, so the list does not jump when it appears.
          className={cn(loading && 'invisible')}
          page={shownPage}
          pageSize={pageSize}
          pageSizeOptions={PAGE_SIZES}
          rangeStart={rangeStart}
          rangeEnd={rangeStart + rows.length - 1}
          loadedCount={loadedCount}
          hasMore={query.hasNextPage}
          hasPrevious={shownPage > 1}
          hasNext={pages.length > shownPage || query.hasNextPage}
          busy={query.isFetchingNextPage}
          onPrevious={() => setPage(shownPage - 1)}
          onNext={showNext}
          onPageSizeChange={showSize}
        />
      )}
    </PageFrame>
  );
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6 p-8">
      <h1 className="text-3xl font-bold">{routePaths.myPrints.label}</h1>
      <Card className="overflow-hidden">
        <div className="bg-primary px-6 py-4 text-primary-foreground">
          <h2 className="text-lg font-semibold">Your print jobs</h2>
        </div>
        <div className="flex flex-col gap-4 p-6">{children}</div>
      </Card>
    </div>
  );
}
