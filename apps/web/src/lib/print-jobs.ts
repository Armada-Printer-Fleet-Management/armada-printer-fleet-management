import { type PrintJobStatus, requestFailure } from '@armada/api-client';
import type { ListPrintJobsResponse } from '@armada/api-client/gen/server/v1/print_job_service_pb';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { useInfiniteQuery } from '@tanstack/react-query';

import { apiClient } from './api';
import { useSession } from './session-context';
import { type PrintJobTab, TAB_STATUSES } from './print-job-status';

/** One job as the My prints page shows it. */
export interface PrintJobRow {
  id: string;
  /** Unset until a file is attached. */
  filename?: string;
  status: PrintJobStatus;
  reason?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PrintJobPage {
  rows: PrintJobRow[];
  nextPageToken: string;
}

/** Every print job query starts with this, so one invalidation refreshes them all. */
export const PRINT_JOBS_KEY = ['print-jobs'] as const;

const REFRESH_MS = 30_000;
const MAX_RETRIES = 3;

function toPage(response: ListPrintJobsResponse): PrintJobPage {
  const filenames = new Map(
    response.files.map((file) => [file.id?.value, file.filename]),
  );
  return {
    rows: response.printJobs.map((job) => ({
      id: job.id?.value ?? '',
      filename: job.fileId ? filenames.get(job.fileId.value) : undefined,
      status: job.status,
      reason: job.statusReason,
      createdAt: job.timeStatus?.createdAt
        ? timestampDate(job.timeStatus.createdAt)
        : undefined,
      updatedAt: job.timeStatus?.updatedAt
        ? timestampDate(job.timeStatus.updatedAt)
        : undefined,
    })),
    nextPageToken: response.page?.nextPageToken ?? '',
  };
}

/** The signed-in user's own jobs in one tab, a server page per page of the list. */
export function useMyPrintJobs(tab: PrintJobTab, pageSize: number) {
  const { session: user, loading } = useSession();
  return useInfiniteQuery({
    // The user's subject keeps one user's jobs from ever showing for another.
    queryKey: [...PRINT_JOBS_KEY, user?.profile.sub, tab, pageSize],
    enabled: !loading && user !== null,
    initialPageParam: '',
    queryFn: async ({ pageParam }) =>
      toPage(
        await apiClient.printJobs.listPrintJobs({
          page: { pageSize, pageToken: pageParam },
          statuses: [...TAB_STATUSES[tab]],
          ownOnly: true,
        }),
      ),
    getNextPageParam: (last) => last.nextPageToken || undefined,
    // Only while the tab is visible: background refetching is off by default.
    refetchInterval: REFRESH_MS,
    // Fail when offline instead of waiting silently, so the page can explain and offer Retry.
    networkMode: 'always',
    // That mode turns this off by default.
    refetchOnReconnect: true,
    retry: (failures, error) =>
      failures < MAX_RETRIES && requestFailure(error) === 'unreachable',
  });
}
