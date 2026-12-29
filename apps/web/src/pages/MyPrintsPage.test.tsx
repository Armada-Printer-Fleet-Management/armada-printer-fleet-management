// @vitest-environment jsdom

import { PrintJobStatus } from '@armada/api-client';
import {
  type ListPrintJobsRequest,
  type ListPrintJobsResponse,
  ListPrintJobsResponseSchema,
} from '@armada/api-client/gen/server/v1/print_job_service_pb';
import { create } from '@bufbuild/protobuf';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from 'oidc-client-ts';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MyPrintsPage } from './MyPrintsPage';

const fakes = vi.hoisted(() => ({
  user: null as { profile: { sub: string } } | null,
  listPrintJobs: vi.fn(),
}));

vi.mock('../lib/session-context', () => ({
  // The page reads only the subject, so a partial user stands in for oidc-client-ts's.
  useSession: () => ({
    session: fakes.user as User | null,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../lib/api', () => ({
  apiClient: { printJobs: { listPrintJobs: fakes.listPrintJobs } },
}));

function signInAs(subject: string) {
  fakes.user = { profile: { sub: subject } };
}

/** A server page of jobs named `<prefix>-<n>.gcode`, numbered from start. */
function jobs(
  prefix: string,
  count: number,
  nextPageToken = '',
  start = 0,
): ListPrintJobsResponse {
  const numbers = Array.from({ length: count }, (_, index) => start + index);
  return create(ListPrintJobsResponseSchema, {
    printJobs: numbers.map((n) => ({
      id: { value: `${prefix}-job-${n}` },
      fileId: { value: `${prefix}-file-${n}` },
      status: PrintJobStatus.IN_PROGRESS,
    })),
    files: numbers.map((n) => ({
      id: { value: `${prefix}-file-${n}` },
      filename: `${prefix}-${n}.gcode`,
    })),
    page: { nextPageToken },
  });
}

/** Thirteen jobs over two pages of ten. */
function twoPages(request: ListPrintJobsRequest): ListPrintJobsResponse {
  return request.page?.pageToken === 'page-2'
    ? jobs('a', 3, '', 10)
    : jobs('a', 10, 'page-2');
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { refetchInterval: false } },
  });
  // A new element each time, so a rerender runs the page again as a sign-in change would.
  const ui = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={{ openNewPrint: () => {} }} />}>
            <Route index element={<MyPrintsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(ui());
  return { client, rerender: () => view.rerender(ui()) };
}

beforeEach(() => {
  signInAs('student-a');
  fakes.listPrintJobs.mockReset();
});
afterEach(cleanup);

describe('my prints paging', () => {
  it('asks for the next page with the token the server gave', async () => {
    fakes.listPrintJobs.mockImplementation((request: ListPrintJobsRequest) =>
      Promise.resolve(twoPages(request)),
    );
    renderPage();
    await screen.findByText('a-0.gcode');

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await screen.findByText('a-10.gcode');
    const request = fakes.listPrintJobs.mock.lastCall?.[0] as
      ListPrintJobsRequest | undefined;
    expect(request?.page?.pageToken).toBe('page-2');
    expect(screen.queryByText('a-0.gcode')).toBeNull();
  });

  it('disables Next when the server gives no next page token', async () => {
    fakes.listPrintJobs.mockResolvedValue(jobs('a', 3));
    renderPage();
    await screen.findByText('a-0.gcode');

    const next = screen.getByRole('button', { name: 'Next' });
    expect(next.hasAttribute('disabled')).toBe(true);
  });

  it('returns to page 1 when the tab changes', async () => {
    fakes.listPrintJobs.mockImplementation((request: ListPrintJobsRequest) =>
      Promise.resolve(twoPages(request)),
    );
    renderPage();
    await screen.findByText('a-0.gcode');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2');

    await userEvent.click(screen.getByRole('radio', { name: 'History' }));

    await screen.findByText('Page 1');
    const request = fakes.listPrintJobs.mock.lastCall?.[0] as
      ListPrintJobsRequest | undefined;
    expect(request?.statuses).toEqual([
      PrintJobStatus.COMPLETED,
      PrintJobStatus.REJECTED,
      PrintJobStatus.NOT_PRINTED,
    ]);
    expect(request?.ownOnly).toBe(true);
  });

  it('returns to page 1 when the page size changes', async () => {
    fakes.listPrintJobs.mockImplementation((request: ListPrintJobsRequest) =>
      Promise.resolve(twoPages(request)),
    );
    renderPage();
    await screen.findByText('a-0.gcode');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2');

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Rows per page' }),
      '20',
    );

    await screen.findByText('Page 1');
    const request = fakes.listPrintJobs.mock.lastCall?.[0] as
      ListPrintJobsRequest | undefined;
    expect(request?.page?.pageSize).toBe(20);
  });

  it('shows the last page with jobs when a refresh removes the current page', async () => {
    fakes.listPrintJobs.mockImplementation((request: ListPrintJobsRequest) =>
      Promise.resolve(twoPages(request)),
    );
    const { client } = renderPage();
    await screen.findByText('a-0.gcode');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('a-10.gcode');

    fakes.listPrintJobs.mockResolvedValue(jobs('a', 8));
    await client.refetchQueries();

    await screen.findByText('a-0.gcode');
    expect(screen.getByText('Page 1')).toBeDefined();
    expect(screen.queryByText('a-10.gcode')).toBeNull();
  });
});

describe('my prints cache', () => {
  it('keeps the jobs and shows the message above them when a refresh fails', async () => {
    fakes.listPrintJobs.mockResolvedValue(jobs('a', 3));
    const { client } = renderPage();
    await screen.findByText('a-0.gcode');

    fakes.listPrintJobs.mockRejectedValue(new Error('server error'));
    await client.refetchQueries();

    const alert = await screen.findByRole('alert');
    const job = screen.getByText('a-0.gcode');
    expect(
      alert.compareDocumentPosition(job) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('never shows one user’s jobs after another signs in', async () => {
    fakes.listPrintJobs.mockResolvedValue(jobs('a', 3));
    const { rerender } = renderPage();
    await screen.findByText('a-0.gcode');

    fakes.listPrintJobs.mockImplementation(() => new Promise(() => {}));
    signInAs('student-b');
    rerender();

    await waitFor(() => expect(screen.queryByText('a-0.gcode')).toBeNull());
  });
});
