// @vitest-environment jsdom

import { PrintJobStatus } from '@armada/api-client';
import { PrintJobSchema } from '@armada/api-client/gen/print_job/v1/print_job_pb';
import {
  CreatePrintJobResponseSchema,
  CreatePrintJobUploadResponseSchema,
  GetPrintJobResponseSchema,
  ListPrintJobsResponseSchema,
  SubmitPrintJobResponseSchema,
} from '@armada/api-client/gen/server/v1/print_job_service_pb';
import { ThemeProvider } from '@armada/ui-kit';
import { create, type MessageInitShape } from '@bufbuild/protobuf';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from 'oidc-client-ts';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MyPrintsPage } from '../pages/MyPrintsPage';
import { AppLayout } from './AppLayout';

const fakes = vi.hoisted(() => ({
  // The server's jobs for this user, which the fake API below reads and changes.
  jobs: [] as { status: number; filename: string }[],
  submitFails: false,
  lists: 0,
}));

vi.mock('../lib/session-context', () => ({
  // The layout and page read only the subject, so a partial user stands in.
  useSession: () => ({
    session: { profile: { sub: 'student-a' } } as unknown as User,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../lib/api', () => {
  const id = { value: 'new-job' };
  const job = (
    status: PrintJobStatus,
  ): MessageInitShape<typeof PrintJobSchema> => ({
    id,
    fileId: { value: 'new-file' },
    status,
  });
  return {
    apiClient: {
      printJobs: {
        createPrintJob: () => {
          fakes.jobs.push({
            status: PrintJobStatus.DRAFT,
            filename: 'part.gcode',
          });
          return Promise.resolve(
            create(CreatePrintJobResponseSchema, {
              printJob: job(PrintJobStatus.DRAFT),
            }),
          );
        },
        createPrintJobUpload: () =>
          Promise.resolve(
            create(CreatePrintJobUploadResponseSchema, {
              slot: { uploadUrl: 'https://storage.example/upload' },
            }),
          ),
        uploadPrintJobFile: () => Promise.resolve(),
        submitPrintJob: () => {
          if (fakes.submitFails) {
            return Promise.reject(new Error('no queue is open'));
          }
          fakes.jobs = fakes.jobs.map((each) => ({
            ...each,
            status: PrintJobStatus.IN_PROGRESS,
          }));
          return Promise.resolve(
            create(SubmitPrintJobResponseSchema, {
              printJob: job(PrintJobStatus.IN_PROGRESS),
            }),
          );
        },
        getPrintJob: () =>
          Promise.resolve(
            create(GetPrintJobResponseSchema, {
              printJob: job(fakes.jobs[0]?.status ?? PrintJobStatus.DRAFT),
            }),
          ),
        // Filters by status, as the server does.
        listPrintJobs: (request: { statuses: PrintJobStatus[] }) => {
          fakes.lists += 1;
          const jobs = fakes.jobs.filter((each) =>
            request.statuses.includes(each.status),
          );
          return Promise.resolve(
            create(ListPrintJobsResponseSchema, {
              printJobs: jobs.map((each, index) => ({
                id: { value: `job-${index}` },
                fileId: { value: `file-${index}` },
                status: each.status,
              })),
              files: jobs.map((each, index) => ({
                id: { value: `file-${index}` },
                filename: each.filename,
              })),
            }),
          );
        },
      },
    },
  };
});

// jsdom has no modal dialogs, which the New print dialog opens.
HTMLDialogElement.prototype.showModal = function showModal(
  this: HTMLDialogElement,
) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.open = false;
};

function renderLayout() {
  const client = new QueryClient({
    defaultOptions: { queries: { refetchInterval: false, retry: false } },
  });
  render(
    <ThemeProvider initialPreference="light" onPreferenceChange={() => {}}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<MyPrintsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

async function submitAPrint() {
  await screen.findByText('You have no prints in progress.');
  const main = screen.getByRole('main');
  await userEvent.click(
    within(main).getByRole('button', { name: 'New print' }),
  );
  const dialog = screen.getByRole('dialog', { hidden: true });
  const input = dialog.querySelector<HTMLInputElement>('#print-file');
  if (!input) throw new Error('The dialog has no file input');
  await userEvent.upload(input, new File(['G1 X1'], 'part.gcode'));
  await userEvent.click(
    within(dialog).getByRole('button', { name: 'Submit print', hidden: true }),
  );
}

beforeEach(() => {
  fakes.jobs = [];
  fakes.submitFails = false;
  fakes.lists = 0;
  // jsdom has no matchMedia, which the theme reads for the system preference.
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('submitting from the layout', () => {
  it('shows the new job in the list without a reload', async () => {
    renderLayout();

    await submitAPrint();

    const main = screen.getByRole('main');
    expect(await within(main).findByText('part.gcode')).toBeDefined();
    expect(within(main).getByText('In progress')).toBeDefined();
  });

  it('leaves a job whose submit failed out of the refreshed list', async () => {
    fakes.submitFails = true;
    renderLayout();

    await submitAPrint();

    await waitFor(() => expect(fakes.lists).toBe(2));
    const main = screen.getByRole('main');
    expect(
      await within(main).findByText('You have no prints in progress.'),
    ).toBeDefined();
    expect(within(main).queryByText('part.gcode')).toBeNull();
  });
});
