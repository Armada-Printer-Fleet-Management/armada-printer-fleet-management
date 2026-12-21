// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import {
  ConnectPrinterConsoleResponseSchema,
  PrinterConsoleModelsSchema,
  PrinterConsoleStatusSchema,
} from '../gen/desktop/v1/printer_console_pb';
import { PrinterStatus } from '../gen/fleet/v1/printer_pb';
import {
  cancelPrinterConsolePrint,
  connectPrinterConsole,
  pausePrinterConsolePrint,
  printerConsoleModels,
  printerConsoleStatus,
  startPrinterConsolePrint,
} from '../ipc/printer-console';
import { PrinterConsolePage } from './PrinterConsolePage';

vi.mock('../ipc/printer-console');

beforeAll(() => {
  // jsdom has no modal dialogs; open and close are all the page needs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  vi.mocked(printerConsoleModels).mockResolvedValue(
    create(PrinterConsoleModelsSchema, { printerModels: ['MK4S'] }),
  );
  vi.mocked(connectPrinterConsole).mockResolvedValue(
    create(ConnectPrinterConsoleResponseSchema, { host: '192.0.2.10' }),
  );
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function connect() {
  const user = userEvent.setup();
  render(<PrinterConsolePage />);
  await user.type(screen.getByLabelText('IPv4 address'), '192.0.2.10');
  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Connect' }));
  await screen.findByText('Connected to 192.0.2.10');
  return user;
}

async function typeFilename(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    screen.getByLabelText('File on the printer'),
    'benchy.bgcode',
  );
}

it('keeps every command disabled until a printer is connected', () => {
  render(<PrinterConsolePage />);

  for (const name of [
    'Read status',
    'Pause',
    'Resume',
    'Cancel print',
    'Info',
  ]) {
    expect(screen.getByRole('button', { name })).toHaveProperty(
      'disabled',
      true,
    );
  }
});

it('enables the commands once connected', async () => {
  await connect();

  for (const name of [
    'Read status',
    'Pause',
    'Resume',
    'Cancel print',
    'Info',
  ]) {
    expect(screen.getByRole('button', { name })).toHaveProperty(
      'disabled',
      false,
    );
  }
});

it('sends nothing when a Start is taken back', async () => {
  const user = await connect();
  await typeFilename(user);

  await user.click(screen.getByRole('button', { name: 'Start' }));
  const dialog = screen.getByRole('dialog', { name: 'Start a real print?' });
  await user.click(within(dialog).getByRole('button', { name: 'Go back' }));

  expect(startPrinterConsolePrint).not.toHaveBeenCalled();
});

it('starts the print once confirmed', async () => {
  const user = await connect();
  await typeFilename(user);

  await user.click(screen.getByRole('button', { name: 'Start' }));
  const dialog = screen.getByRole('dialog', { name: 'Start a real print?' });
  await user.click(within(dialog).getByRole('button', { name: 'Start print' }));

  expect(startPrinterConsolePrint).toHaveBeenCalledWith({
    filename: 'benchy.bgcode',
  });
});

it('cancels the print only once confirmed', async () => {
  const user = await connect();

  await user.click(screen.getByRole('button', { name: 'Cancel print' }));
  expect(cancelPrinterConsolePrint).not.toHaveBeenCalled();
  const dialog = screen.getByRole('dialog', { name: 'Cancel the print?' });
  await user.click(
    within(dialog).getByRole('button', { name: 'Cancel print' }),
  );

  expect(cancelPrinterConsolePrint).toHaveBeenCalledOnce();
});

it('shows a status snapshot that changes only when read again', async () => {
  const observedAt = new Date(2026, 11, 20, 14, 30, 5);
  vi.mocked(printerConsoleStatus).mockResolvedValue(
    create(PrinterConsoleStatusSchema, {
      status: PrinterStatus.PRINTING,
      progressPercent: 42,
      filename: 'benchy.bgcode',
      observedAt: timestampFromDate(observedAt),
    }),
  );
  const user = await connect();

  await user.click(screen.getByRole('button', { name: 'Read status' }));

  expect(await screen.findByText('Printing')).toBeTruthy();
  expect(screen.getByText('benchy.bgcode')).toBeTruthy();
  const bar = screen.getByRole('progressbar', { name: 'Print progress' });
  expect(bar.getAttribute('aria-valuenow')).toBe('42');
  expect(
    screen.getByText(`42% · read at ${observedAt.toLocaleTimeString()}`),
  ).toBeTruthy();

  vi.mocked(printerConsoleStatus).mockResolvedValue(
    create(PrinterConsoleStatusSchema, { status: PrinterStatus.IDLE }),
  );
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(printerConsoleStatus).toHaveBeenCalledOnce();
  expect(bar.getAttribute('aria-valuenow')).toBe('42');
});

it('shows a failed command in an alert', async () => {
  vi.mocked(pausePrinterConsolePrint).mockRejectedValue(
    new Error('192.0.2.10 has no print to pause'),
  );
  const user = await connect();

  await user.click(screen.getByRole('button', { name: 'Pause' }));

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Pause failed: 192.0.2.10 has no print to pause',
  );
});

it('disables the commands when a reconnect fails', async () => {
  const user = await connect();
  vi.mocked(connectPrinterConsole).mockRejectedValue(
    new Error('192.0.2.11 did not answer'),
  );

  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Connect' }));

  await screen.findByRole('alert');
  expect(screen.queryByText('Connected to 192.0.2.10')).toBeNull();
  expect(screen.getByRole('button', { name: 'Pause' })).toHaveProperty(
    'disabled',
    true,
  );
});
