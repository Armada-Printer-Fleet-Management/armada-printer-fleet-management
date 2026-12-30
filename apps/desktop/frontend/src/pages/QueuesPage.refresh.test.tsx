// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { FileSchema } from '../gen/content_asset/v1/file_pb';
import {
  PrintJobSchema,
  PrintJobStatus,
} from '../gen/print_job/v1/print_job_pb';
import { PrinterQueueSchema } from '../gen/queue/v1/printer_queue_pb';
import { ListFilesResponseSchema } from '../gen/server/v1/file_service_pb';
import { ListPrintJobsResponseSchema } from '../gen/server/v1/print_job_service_pb';
import { ListPrinterQueuesResponseSchema } from '../gen/server/v1/printer_queue_service_pb';
import { listFiles } from '../ipc/file';
import { listPrintJobs } from '../ipc/print-job';
import { listPrinterQueues } from '../ipc/printer-queue';
import { QueuesPage } from './QueuesPage';

vi.mock('../ipc/file', () => ({ listFiles: vi.fn() }));
vi.mock('../ipc/print-job', () => ({ listPrintJobs: vi.fn() }));
vi.mock('../ipc/printer-queue', () => ({ listPrinterQueues: vi.fn() }));

const REFRESH_MS = 5000;
const OUT_OF_DATE = /^These prints may be out of date/;

interface Print {
  /** When it was created, and so its place: the server lists the highest first. */
  created: number;
  status: PrintJobStatus;
}

// What the server holds, which each test changes between refreshes. Prints are keyed by name.
let queues: { name: string; isActive: boolean }[];
let prints: Map<string, Print>;

function addPrint(created: number, status = PrintJobStatus.SUBMITTED) {
  prints.set(`print-${created}`, { created, status });
}

/** Rejects a print, so it is no longer waiting. */
function removePrint(name: string) {
  setStatus(name, PrintJobStatus.REJECTED);
}

function setStatus(name: string, status: PrintJobStatus) {
  const print = prints.get(name);
  if (!print) throw new Error(`the server has no ${name}`);
  prints.set(name, { ...print, status });
}

function queuesReply() {
  return create(ListPrinterQueuesResponseSchema, {
    printerQueues: queues.map(({ name, isActive }) =>
      create(PrinterQueueSchema, { id: { value: name }, name, isActive }),
    ),
  });
}

/** Pages like the server: a token is the last print's place, which outlives the print itself. */
function printsReply(request: Parameters<typeof listPrintJobs>[0]) {
  const size = request?.page?.pageSize ?? 0;
  const after = Number(request?.page?.pageToken || Infinity);
  const matching = [...prints.entries()]
    .filter(([, { status }]) => request?.statuses?.includes(status))
    .filter(([, { created }]) => created < after)
    .sort(([, a], [, b]) => b.created - a.created);
  const items = matching.slice(0, size);
  const last = items.at(-1)?.[1].created;
  return create(ListPrintJobsResponseSchema, {
    printJobs: items.map(([name, { status }]) =>
      create(PrintJobSchema, {
        id: { value: name },
        fileId: { value: name },
        status,
      }),
    ),
    page: { nextPageToken: matching.length > size ? String(last) : '' },
  });
}

beforeEach(() => {
  // Moves on with real time too, which the testing library's own waiting relies on.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  queues = [{ name: 'ENME 561', isActive: true }];
  prints = new Map();
  vi.mocked(listPrinterQueues).mockImplementation(() =>
    Promise.resolve(queuesReply()),
  );
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    Promise.resolve(printsReply(request)),
  );
  vi.mocked(listFiles).mockImplementation((request) =>
    Promise.resolve(
      create(ListFilesResponseSchema, {
        files: (request?.fileIds ?? []).map(({ value }) =>
          create(FileSchema, { id: { value }, filename: value }),
        ),
      }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.mocked(listPrinterQueues).mockReset();
  vi.mocked(listPrintJobs).mockReset();
  vi.mocked(listFiles).mockReset();
});

/** Opens the page on a server holding this many submitted prints, print-1 being the oldest. */
async function openWith(count: number) {
  for (let created = 1; created <= count; created++) addPrint(created);
  render(<QueuesPage />);
  await rows();
}

/** The rows' names and statuses, in order. */
async function rows() {
  const list = await screen.findByRole('list', {
    name: /^Prints in/,
    busy: false,
  });
  return within(list)
    .getAllByRole('listitem')
    .map((item) => {
      const name = within(item).getByText(/^print-/).textContent;
      const status = within(item).getByText(
        /^(Submitted|Pending approval|Approved)$/,
      ).textContent;
      return `${name} ${status}`;
    });
}

async function names() {
  return (await rows()).map((text) => text.split(' ')[0]);
}

/** print-<from> down to print-<to>, the order the server lists them in. */
function printsFrom(from: number, to: number) {
  return Array.from({ length: from - to + 1 }, (_, i) => `print-${from - i}`);
}

function refresh() {
  return act(() => vi.advanceTimersByTimeAsync(REFRESH_MS));
}

function turnTo(button: 'Next' | 'Previous') {
  return userEvent.click(screen.getByRole('button', { name: button }));
}

async function filterBy(option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Filter' }));
  await userEvent.click(screen.getByRole('option', { name: option }));
}

/** Refreshes after a change, and checks the page asked again yet shows the same rows. */
async function expectNoDifference(change: () => void) {
  const before = await rows();
  const asked = vi.mocked(listPrintJobs).mock.calls.length;
  change();
  await refresh();
  expect(vi.mocked(listPrintJobs).mock.calls.length).toBeGreaterThan(asked);
  expect(await rows()).toEqual(before);
}

it('adds a new print to the page it belongs on', async () => {
  await openWith(2);
  addPrint(3);
  await refresh();
  expect(await names()).toEqual(['print-3', 'print-2', 'print-1']);
});

it('moves a print onto this page when a new one pushes it off the page before', async () => {
  await openWith(12);
  await turnTo('Next');
  expect(await names()).toEqual(['print-2', 'print-1']);

  addPrint(13);
  await refresh();
  expect(await names()).toEqual(['print-3', 'print-2', 'print-1']);

  await turnTo('Previous');
  expect(await names()).toEqual(printsFrom(13, 4));
  await turnTo('Next');
  expect(await names()).toEqual(['print-3', 'print-2', 'print-1']);
});

it('changes nothing when a new print is not in the filter', async () => {
  await openWith(2);
  await filterBy('Submitted');
  await expectNoDifference(() => addPrint(3, PrintJobStatus.APPROVED));
});

it('removes a print that leaves, and fills the page from the next one', async () => {
  await openWith(12);
  expect(await names()).toEqual(printsFrom(12, 3));
  removePrint('print-12');
  await refresh();
  expect(await names()).toEqual(printsFrom(11, 2));
});

it('moves a print off this page when one leaves the page before', async () => {
  await openWith(12);
  await turnTo('Next');
  removePrint('print-7');
  await refresh();
  expect(await names()).toEqual(['print-1']);

  await turnTo('Previous');
  expect(await names()).toEqual([...printsFrom(12, 8), ...printsFrom(6, 2)]);
});

it('changes nothing when a print outside the filter leaves', async () => {
  addPrint(3, PrintJobStatus.APPROVED);
  await openWith(2);
  await filterBy('Submitted');
  await expectNoDifference(() => removePrint('print-3'));
});

it('shows every print once after one leaves an earlier page and the user goes back', async () => {
  await openWith(22);
  await turnTo('Next');
  expect(await names()).toEqual(printsFrom(12, 3));
  // The print just before this page.
  removePrint('print-13');
  await refresh();
  expect(await names()).toEqual(printsFrom(11, 2));

  await turnTo('Previous');
  const shown = await names();
  await turnTo('Next');
  shown.push(...(await names()));
  await turnTo('Next');
  shown.push(...(await names()));

  expect(shown).toEqual([...printsFrom(22, 14), ...printsFrom(12, 1)]);
});

it('updates a print whose status changes', async () => {
  await openWith(2);
  setStatus('print-1', PrintJobStatus.UNDER_REVIEW);
  await refresh();
  expect(await rows()).toEqual([
    'print-2 Submitted',
    'print-1 Pending approval',
  ]);
});

it('changes nothing when a print on another page is modified', async () => {
  await openWith(12);
  await turnTo('Next');
  await expectNoDifference(() =>
    setStatus('print-12', PrintJobStatus.APPROVED),
  );
});

it('drops a print that stops matching the filter and adds one that starts to', async () => {
  addPrint(3, PrintJobStatus.APPROVED);
  await openWith(2);
  await filterBy('Submitted');
  expect(await names()).toEqual(['print-2', 'print-1']);

  setStatus('print-2', PrintJobStatus.UNDER_REVIEW);
  setStatus('print-3', PrintJobStatus.SUBMITTED);
  await refresh();

  expect(await names()).toEqual(['print-3', 'print-1']);
});

it('puts an older print that joins the queue in its place by date', async () => {
  addPrint(1);
  addPrint(3);
  await openWith(0);
  addPrint(2);
  await refresh();
  expect(await names()).toEqual(['print-3', 'print-2', 'print-1']);
});

it('shows a queue being turned off, and keeps it open', async () => {
  queues.push({ name: 'General', isActive: true });
  await openWith(1);
  queues = [
    { name: 'ENME 561', isActive: false },
    { name: 'General', isActive: true },
  ];
  await refresh();

  const open = within(screen.getByRole('tabpanel', { name: 'ENME 561' }));
  expect(open.getByText('Not accepting')).toBeTruthy();
});

it('shows every queue, and disables the toggle, once none are active', async () => {
  queues = [
    { name: 'ENME 561', isActive: true },
    { name: 'Design course', isActive: false },
  ];
  await openWith(1);
  await userEvent.click(screen.getByRole('radio', { name: 'Active' }));
  expect(screen.getAllByRole('tab')).toHaveLength(1);

  queues = queues.map((queue) => ({ ...queue, isActive: false }));
  await refresh();

  expect(screen.getAllByRole('tab')).toHaveLength(2);
  const all = screen.getByRole<HTMLInputElement>('radio', { name: 'All' });
  expect([all.checked, all.matches(':disabled')]).toEqual([true, true]);
});

it('keeps the rows when a refresh fails, says so, and recovers', async () => {
  await openWith(2);
  expect(screen.getByText('Live')).toBeTruthy();

  vi.mocked(listPrintJobs).mockRejectedValueOnce(new Error('backend error'));
  await refresh();
  expect(await names()).toEqual(['print-2', 'print-1']);
  expect(screen.getByText(OUT_OF_DATE)).toBeTruthy();
  expect(screen.getByText('Reconnecting')).toBeTruthy();

  addPrint(3);
  await refresh();
  expect(await names()).toEqual(['print-3', 'print-2', 'print-1']);
  expect(screen.queryByText(OUT_OF_DATE)).toBeNull();
  expect(screen.getByText('Live')).toBeTruthy();
});

it.each([
  ['queues', listPrinterQueues, 'Could not load the queues'],
  ['prints', listPrintJobs, 'Could not load the prints in ENME 561'],
])(
  'comes back by itself after the %s first fail to load',
  async (_, request, message) => {
    addPrint(1);
    vi.mocked(request).mockRejectedValueOnce(new Error('backend error'));
    render(<QueuesPage />);
    expect(await screen.findByText(message)).toBeTruthy();

    await refresh();
    expect(await names()).toEqual(['print-1']);
    expect(screen.queryByText(message)).toBeNull();
  },
);

it('asks for no prints when the queues fail to refresh, and keeps the rows', async () => {
  await openWith(2);
  const asked = vi.mocked(listPrintJobs).mock.calls.length;
  vi.mocked(listPrinterQueues).mockRejectedValueOnce(
    new Error('backend error'),
  );
  await refresh();

  expect(vi.mocked(listPrintJobs).mock.calls.length).toBe(asked);
  expect(await names()).toEqual(['print-2', 'print-1']);
  expect(screen.getByText(OUT_OF_DATE)).toBeTruthy();
});

it('never starts a refresh while one is still running', async () => {
  await openWith(1);
  const asked = vi.mocked(listPrintJobs).mock.calls.length;
  let reply: () => void = () => undefined;
  vi.mocked(listPrintJobs).mockImplementationOnce(
    (request) =>
      new Promise((resolve) => {
        reply = () => resolve(printsReply(request));
      }),
  );

  await refresh();
  await refresh();
  await refresh();
  expect(vi.mocked(listPrintJobs).mock.calls.length).toBe(asked + 1);

  reply();
  await refresh();
  expect(vi.mocked(listPrintJobs).mock.calls.length).toBe(asked + 2);
});

it.each([
  ['leaves', 'print-1', printsFrom(11, 2)],
  ['moves up a page', 'print-11', printsFrom(10, 1)],
])(
  'opens the page before when the last print on a page %s',
  async (_, removed, left) => {
    await openWith(11);
    await turnTo('Next');
    expect(await names()).toEqual(['print-1']);
    removePrint(removed);
    await refresh();
    expect(await names()).toEqual(left);
    expect(screen.getByText('Page 1')).toBeTruthy();
  },
);
