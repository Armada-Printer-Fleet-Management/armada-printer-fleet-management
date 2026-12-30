// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { requestFailureMessage } from '@armada/ui-kit';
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

beforeEach(() => {
  havePrints([]);
});

afterEach(() => {
  cleanup();
  vi.mocked(listPrinterQueues).mockReset();
  vi.mocked(listPrintJobs).mockReset();
  vi.mocked(listFiles).mockReset();
});

/** A queue whose ID is its name, accepting prints unless told otherwise. */
function queue(name: string, isActive = true) {
  return create(PrinterQueueSchema, { id: { value: name }, name, isActive });
}

function inactive(name: string) {
  return queue(name, false);
}

function page(queues: ReturnType<typeof queue>[], nextPageToken = '') {
  return create(ListPrinterQueuesResponseSchema, {
    printerQueues: queues,
    page: { nextPageToken },
  });
}

/** A waiting print of the file with this name. */
interface Print {
  filename: string;
  status?: PrintJobStatus;
  /** Left out of the file records the server returns. */
  fileMissing?: boolean;
}

/** A page of prints, each one's ID and file ID being its file's name. */
function printPage(prints: Print[], nextPageToken = '') {
  return create(ListPrintJobsResponseSchema, {
    printJobs: prints.map(({ filename, status }) =>
      create(PrintJobSchema, {
        id: { value: filename },
        fileId: { value: filename },
        status: status ?? PrintJobStatus.SUBMITTED,
      }),
    ),
    page: { nextPageToken },
  });
}

/** As many prints as a page holds, since the server only says there are more after a full one. */
const FULL_PAGE: Print[] = [
  { filename: 'first.gcode' },
  ...Array.from({ length: 9 }, (_, i) => ({ filename: `filler-${i}.gcode` })),
];

/** Gives every file asked for a record, except the ones missing. */
function haveFiles(missing: string[] = []) {
  vi.mocked(listFiles).mockImplementation((request) =>
    Promise.resolve(
      create(ListFilesResponseSchema, {
        files: (request?.fileIds ?? [])
          .map((id) => id.value ?? '')
          .filter((filename) => !missing.includes(filename))
          .map((filename) =>
            create(FileSchema, { id: { value: filename }, filename }),
          ),
      }),
    ),
  );
}

/** Sets the prints the server returns for every queue. */
function havePrints(prints: Print[]) {
  vi.mocked(listPrintJobs).mockResolvedValue(printPage(prints));
  haveFiles(
    prints.filter((print) => print.fileMissing).map((print) => print.filename),
  );
}

/** Sets every print the server holds. Like the server, it returns only the statuses asked for. */
function havePrintsToFilter(prints: Print[]) {
  haveFiles();
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    Promise.resolve(
      printPage(
        prints.filter(({ status }) =>
          request?.statuses?.some((wanted) => wanted === status),
        ),
      ),
    ),
  );
}

function unreachable(): Error {
  const error = new Error('backend error');
  error.name = 'Unavailable';
  return error;
}

/** A reply that arrives only when the test sends it. */
function heldReply<T>() {
  let send: (value: T) => void = () => undefined;
  const reply = new Promise<T>((resolve) => {
    send = resolve;
  });
  return { reply, send };
}

/** The row holding this text. */
async function row(text: string) {
  const list = await screen.findByRole('list', {
    name: /^Prints in/,
    busy: false,
  });
  const found = within(list)
    .getAllByRole('listitem')
    .find((item) => within(item).queryByText(text));
  if (!found) throw new Error(`no row shows ${text}`);
  return found;
}

/** The file names on the rows, in order. */
async function printNames() {
  const list = await screen.findByRole('list', {
    name: /^Prints in/,
    busy: false,
  });
  return within(list)
    .getAllByText(/\.gcode$/)
    .map((name) => name.textContent);
}

async function filterBy(option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Filter' }));
  await userEvent.click(screen.getByRole('option', { name: option }));
}

async function renderPage(...queues: ReturnType<typeof queue>[]) {
  vi.mocked(listPrinterQueues).mockResolvedValue(page(queues));
  render(<QueuesPage />);
  await screen.findAllByRole('tab');
}

/** The names on the tabs, in order, without the status read out after each. */
function tabNames() {
  return screen
    .getAllByRole('tab')
    .map((tab) => tab.textContent?.replace(/, (not )?accepting prints$/, ''));
}

function openTab() {
  return screen
    .getByRole('tab', { selected: true })
    .textContent?.replace(/, (not )?accepting prints$/, '');
}

function show(option: 'All' | 'Active') {
  return userEvent.click(screen.getByRole('radio', { name: option }));
}

it('gives every queue a tab, including those on later server pages', async () => {
  vi.mocked(listPrinterQueues)
    .mockResolvedValueOnce(page([queue('ENME 561')], 'second-page'))
    .mockResolvedValueOnce(page([queue('General')]));
  render(<QueuesPage />);

  expect(await screen.findByRole('tab', { name: /^General/ })).toBeTruthy();
  expect(tabNames()).toEqual(['ENME 561', 'General']);
  expect(listPrinterQueues).toHaveBeenLastCalledWith({
    page: { pageToken: 'second-page' },
  });
});

it('orders tabs active first, then A to Z ignoring case, and opens the first', async () => {
  await renderPage(
    inactive('Zebra club'),
    queue('solar car'),
    inactive('Design course'),
    queue('Robotics club'),
    queue('General'),
  );

  expect(tabNames()).toEqual([
    'General',
    'Robotics club',
    'solar car',
    'Design course',
    'Zebra club',
  ]);
  expect(openTab()).toBe('General');
});

it('opens the first queue when none are active', async () => {
  await renderPage(inactive('Zebra club'), inactive('Design course'));

  expect(openTab()).toBe('Design course');
});

it('opens the queue whose tab is clicked and leaves the tabs in place', async () => {
  await renderPage(queue('ENME 561'), queue('General'));

  await userEvent.click(screen.getByRole('tab', { name: /^General/ }));

  expect(openTab()).toBe('General');
  expect(tabNames()).toEqual(['ENME 561', 'General']);
});

it('removes and restores only inactive tabs with the toggle', async () => {
  await renderPage(
    queue('ENME 561'),
    inactive('Design course'),
    queue('General'),
  );

  await show('Active');
  expect(tabNames()).toEqual(['ENME 561', 'General']);

  await show('All');
  expect(tabNames()).toEqual(['ENME 561', 'General', 'Design course']);
});

it('keeps an inactive queue open, with its tab last, when the toggle hides the rest', async () => {
  await renderPage(
    queue('ENME 561'),
    inactive('Design course'),
    inactive('Zebra club'),
  );
  await userEvent.click(screen.getByRole('tab', { name: /^Zebra club/ }));

  await show('Active');

  expect(tabNames()).toEqual(['ENME 561', 'Zebra club']);
  expect(openTab()).toBe('Zebra club');
});

it('drops the inactive tab once another queue is opened', async () => {
  await renderPage(queue('ENME 561'), inactive('Design course'));
  await userEvent.click(screen.getByRole('tab', { name: /^Design course/ }));
  await show('Active');

  await userEvent.click(screen.getByRole('tab', { name: /^ENME 561/ }));

  expect(tabNames()).toEqual(['ENME 561']);
});

it('shows the New queue button, disabled until it does something', async () => {
  await renderPage(queue('ENME 561'));

  expect(
    screen.getByRole('button', { name: 'New queue' }).matches(':disabled'),
  ).toBe(true);
});

it('disables the toggle when no queue is active', async () => {
  await renderPage(inactive('Design course'));

  expect(
    screen.getByRole('radio', { name: 'Active' }).matches(':disabled'),
  ).toBe(true);
});

it('asks only for the waiting prints of the open queue', async () => {
  havePrints([{ filename: 'bracket.gcode' }]);
  await renderPage(queue('ENME 561'), queue('General'));

  await row('bracket.gcode');
  await userEvent.click(screen.getByRole('tab', { name: /^General/ }));

  await vi.waitFor(() => expect(listPrintJobs).toHaveBeenCalledTimes(2));
  const waiting = [
    PrintJobStatus.SUBMITTED,
    PrintJobStatus.UNDER_REVIEW,
    PrintJobStatus.APPROVED,
  ];
  const asked = vi
    .mocked(listPrintJobs)
    .mock.calls.map(([request]) => [
      request?.printerQueueId?.value,
      request?.statuses,
    ]);
  expect(asked).toEqual([
    ['ENME 561', waiting],
    ['General', waiting],
  ]);
});

it.each([
  ['Submitted', PrintJobStatus.SUBMITTED],
  ['Pending approval', PrintJobStatus.UNDER_REVIEW],
  ['Approved', PrintJobStatus.APPROVED],
])('labels a print %s', async (label, status) => {
  havePrints([{ filename: 'bracket.gcode', status }]);
  await renderPage(queue('ENME 561'));

  expect(
    within(await row('bracket.gcode')).getByText(label, { exact: true }),
  ).toBeTruthy();
});

it('starts with medium rows and changes them to small or large', async () => {
  havePrints([{ filename: 'bracket.gcode' }]);
  await renderPage(queue('ENME 561'));
  const size = async () =>
    (await row('bracket.gcode'))
      .querySelector('[data-size]')
      ?.getAttribute('data-size');

  expect(await size()).toBe('medium');
  await userEvent.click(screen.getByRole('radio', { name: 'Small' }));
  expect(await size()).toBe('small');
  await userEvent.click(screen.getByRole('radio', { name: 'Large' }));
  expect(await size()).toBe('large');
});

it('shows N/A for the weight and print time, which are not known yet', async () => {
  havePrints([{ filename: 'bracket.gcode' }]);
  await renderPage(queue('ENME 561'));

  const text = (await row('bracket.gcode')).textContent;

  expect(text).toContain('Weight: N/A');
  expect(text).toContain('Print time: N/A');
});

it('flags a print whose file record is missing, and still shows it', async () => {
  havePrints([
    { filename: 'bracket.gcode' },
    { filename: 'gone.gcode', fileMissing: true },
  ]);
  await renderPage(queue('ENME 561'));

  const missing = within(await row('Unknown file'));
  expect(missing.getByText('File missing')).toBeTruthy();
  expect(missing.getByText('Submitted')).toBeTruthy();
  expect(
    within(await row('bracket.gcode')).queryByText('File missing'),
  ).toBeNull();
});

it('shows a skeleton while the queues and then the prints load', async () => {
  const queues = heldReply<ReturnType<typeof page>>();
  const prints = heldReply<ReturnType<typeof printPage>>();
  vi.mocked(listPrinterQueues).mockReturnValue(queues.reply);
  vi.mocked(listPrintJobs).mockReturnValue(prints.reply);
  render(<QueuesPage />);

  expect(screen.queryByRole('status')).toBeNull();
  expect((await screen.findByRole('status')).textContent).toContain(
    'Loading queues',
  );

  queues.send(page([queue('ENME 561')]));
  // At once, since the wait already has a skeleton on screen.
  await screen.findByRole('tab');
  expect(screen.getByRole('status').textContent).toBe('Loading prints');
  expect(screen.queryByText('Loading queues')).toBeNull();

  prints.send(printPage([{ filename: 'bracket.gcode' }]));
  await row('bracket.gcode');
  expect(screen.queryByRole('status')).toBeNull();
});

it('keeps the last page on screen while the next loads, until that is slow', async () => {
  haveFiles();
  const slow = heldReply<ReturnType<typeof printPage>>();
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    request?.page?.pageToken === 'later'
      ? slow.reply
      : Promise.resolve(printPage(FULL_PAGE, 'later')),
  );
  await renderPage(queue('ENME 561'));
  await row('first.gcode');

  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('first.gcode')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();

  expect(await screen.findByText('Loading prints')).toBeTruthy();
  expect(screen.queryByText('first.gcode')).toBeNull();

  slow.send(printPage([{ filename: 'second.gcode' }]));
  await row('second.gcode');
});

it.each([
  [
    'queue',
    () => userEvent.click(screen.getByRole('tab', { name: /^General/ })),
  ],
  ['filter', () => filterBy('Submitted')],
  ['page', () => userEvent.click(screen.getByRole('button', { name: 'Next' }))],
])(
  'keeps the paging controls still while another %s loads, and only its numbers wait',
  async (_, change) => {
    haveFiles();
    vi.mocked(listPrintJobs).mockResolvedValueOnce(
      printPage(FULL_PAGE, 'later'),
    );
    await renderPage(queue('ENME 561'), queue('General'));
    await row('first.gcode');
    const controls = screen.getByRole('navigation', { name: 'Pagination' });
    const next = within(controls).getByRole('button', { name: 'Next' });
    const numbers = 'Showing 1–10 of 10+';
    const slow = heldReply<ReturnType<typeof printPage>>();
    vi.mocked(listPrintJobs).mockReturnValue(slow.reply);

    await change();
    expect(within(controls).getByText(numbers)).toBeTruthy();
    expect(next.hasAttribute('disabled')).toBe(false);

    expect(await screen.findByText('Loading prints')).toBeTruthy();
    expect(within(controls).queryByText(numbers)).toBeNull();
    // The very same controls, with nowhere to go until the page arrives.
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBe(
      controls,
    );
    expect(next.hasAttribute('disabled')).toBe(true);
  },
);

it('loads later prints only when asked, and goes back', async () => {
  haveFiles();
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    Promise.resolve(
      request?.page?.pageToken === 'later'
        ? printPage([{ filename: 'second.gcode' }])
        : printPage(FULL_PAGE, 'later'),
    ),
  );
  await renderPage(queue('ENME 561'));

  await row('first.gcode');
  expect(listPrintJobs).toHaveBeenCalledTimes(1);

  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await row('second.gcode');
  expect(screen.queryByText('first.gcode')).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
  await row('first.gcode');
});

it('shows whether the open queue accepts prints, and its join code', async () => {
  vi.mocked(listPrinterQueues).mockResolvedValue(
    page([
      create(PrinterQueueSchema, {
        id: { value: 'ENME 561' },
        name: 'ENME 561',
        isActive: true,
        joinCode: 'ENME-7Q4K',
      }),
      inactive('Design course'),
    ]),
  );
  render(<QueuesPage />);

  const open = within(
    await screen.findByRole('tabpanel', { name: 'ENME 561' }),
  );
  expect(open.getByText('Accepting')).toBeTruthy();
  expect(open.getByText('ENME-7Q4K')).toBeTruthy();

  await userEvent.click(screen.getByRole('tab', { name: /^Design course/ }));
  const other = within(screen.getByRole('tabpanel', { name: 'Design course' }));
  expect(other.getByText('Not accepting')).toBeTruthy();
  expect(other.queryByText('Join code')).toBeNull();
});

it('says so when there are no queues', async () => {
  vi.mocked(listPrinterQueues).mockResolvedValue(page([]));
  render(<QueuesPage />);

  expect(await screen.findByText('No queues yet')).toBeTruthy();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(listPrintJobs).not.toHaveBeenCalled();
});

it('says so when the open queue has no waiting prints', async () => {
  await renderPage(queue('ENME 561'));

  expect(await screen.findByText('No prints waiting')).toBeTruthy();
  expect(
    screen.getByText(
      'New prints for ENME 561 will appear here as users submit them.',
    ),
  ).toBeTruthy();
});

it('explains when the queues cannot load, asks for no prints, and retries', async () => {
  vi.mocked(listPrinterQueues)
    .mockRejectedValueOnce(unreachable())
    .mockResolvedValueOnce(page([queue('ENME 561')]));
  render(<QueuesPage />);

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Could not load the queues');
  expect(alert.textContent).toContain(requestFailureMessage('unreachable'));
  expect(screen.getByText('Queues unavailable')).toBeTruthy();
  expect(listPrintJobs).not.toHaveBeenCalled();

  await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

  expect(await screen.findByRole('tab', { name: /^ENME 561/ })).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('explains when only the prints cannot load, and retries just those', async () => {
  haveFiles();
  vi.mocked(listPrintJobs)
    .mockRejectedValueOnce(unreachable())
    .mockResolvedValueOnce(printPage([{ filename: 'bracket.gcode' }]));
  await renderPage(queue('ENME 561'), queue('General'));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Could not load the prints in ENME 561');
  expect(tabNames()).toEqual(['ENME 561', 'General']);

  await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

  await row('bracket.gcode');
  expect(listPrinterQueues).toHaveBeenCalledTimes(1);
});

it('never shows a late reply under another queue', async () => {
  haveFiles();
  const slow = heldReply<ReturnType<typeof printPage>>();
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    request?.printerQueueId?.value === 'ENME 561'
      ? slow.reply
      : Promise.resolve(printPage([{ filename: 'general.gcode' }])),
  );
  await renderPage(queue('ENME 561'), queue('General'));

  await userEvent.click(screen.getByRole('tab', { name: /^General/ }));
  await row('general.gcode');
  slow.send(printPage([{ filename: 'late.gcode' }]));
  // Long enough for the late reply and its file records to be handled.
  await new Promise((resolve) => setTimeout(resolve, 50));

  await row('general.gcode');
  expect(screen.queryByText('late.gcode')).toBeNull();
});

const ONE_OF_EACH: Print[] = [
  { filename: 'submitted.gcode', status: PrintJobStatus.SUBMITTED },
  { filename: 'pending.gcode', status: PrintJobStatus.UNDER_REVIEW },
  { filename: 'approved.gcode', status: PrintJobStatus.APPROVED },
  { filename: 'rejected.gcode', status: PrintJobStatus.REJECTED },
];

it.each([
  ['Submitted', 'submitted.gcode'],
  ['Pending approval', 'pending.gcode'],
  ['Approved', 'approved.gcode'],
])('shows only %s prints when filtered to them', async (option, filename) => {
  havePrintsToFilter(ONE_OF_EACH);
  await renderPage(queue('ENME 561'));
  await row('submitted.gcode');

  await filterBy(option);

  expect(await printNames()).toEqual([filename]);
});

it('starts with every waiting status and nothing else, and goes back to that', async () => {
  const waiting = ['submitted.gcode', 'pending.gcode', 'approved.gcode'];
  havePrintsToFilter(ONE_OF_EACH);
  await renderPage(queue('ENME 561'));
  expect(await printNames()).toEqual(waiting);

  await filterBy('Approved');
  expect(await printNames()).toEqual(['approved.gcode']);

  await filterBy('All statuses');
  expect(await printNames()).toEqual(waiting);
});

it('shows only the last filter chosen when it changes quickly', async () => {
  havePrintsToFilter(ONE_OF_EACH);
  await renderPage(queue('ENME 561'));
  await row('submitted.gcode');
  const slow = heldReply<ReturnType<typeof printPage>>();
  vi.mocked(listPrintJobs).mockReturnValueOnce(slow.reply);

  await filterBy('Approved');
  await filterBy('Pending approval');
  expect(await printNames()).toEqual(['pending.gcode']);
  slow.send(printPage([{ filename: 'late.gcode' }]));
  // Long enough for the late reply and its file records to be handled.
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(await printNames()).toEqual(['pending.gcode']);
});

it('returns to the first page when the filter changes', async () => {
  haveFiles();
  vi.mocked(listPrintJobs).mockImplementation((request) =>
    Promise.resolve(
      request?.page?.pageToken === 'later'
        ? printPage([{ filename: 'second.gcode' }])
        : printPage(FULL_PAGE, 'later'),
    ),
  );
  await renderPage(queue('ENME 561'));
  await row('first.gcode');
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await row('second.gcode');

  await filterBy('Submitted');

  await row('first.gcode');
  expect(screen.getByText('Page 1')).toBeTruthy();
});

it('tells no matches apart from an empty queue, with a way back', async () => {
  havePrintsToFilter([
    { filename: 'submitted.gcode', status: PrintJobStatus.SUBMITTED },
  ]);
  await renderPage(queue('ENME 561'));
  await row('submitted.gcode');

  await filterBy('Approved');
  expect(await screen.findByText('No approved prints')).toBeTruthy();
  expect(screen.queryByText('No prints waiting')).toBeNull();

  await userEvent.click(
    screen.getByRole('button', { name: 'Show all statuses' }),
  );
  await row('submitted.gcode');
});

it('keeps the filter on when another queue is opened', async () => {
  havePrintsToFilter(ONE_OF_EACH);
  await renderPage(queue('ENME 561'), queue('General'));
  await row('submitted.gcode');
  await filterBy('Approved');

  await userEvent.click(screen.getByRole('tab', { name: /^General/ }));

  expect(openTab()).toBe('General');
  expect(await printNames()).toEqual(['approved.gcode']);
  expect(
    screen.getByRole('combobox', { name: 'Filter' }).textContent,
  ).toContain('Approved');
});
