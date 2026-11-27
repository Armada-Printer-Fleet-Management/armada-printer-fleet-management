// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { TableColumn } from '../lib/table-columns';
import { TableSkeleton, TableSkeletonRows } from './skeleton';
import { Table, TableBody, TableCell, TableRow } from './table';
import { TableColumnHeader, useTableColumns } from './table-columns';

// At 1000 pixels wide, ten pixels are one percent.
const TABLE_WIDTH = 1000;
const COLUMNS: readonly TableColumn[] = [
  { id: 'name', label: 'Name', width: 2, minWidth: 100 },
  { id: 'email', label: 'Email', width: 2, minWidth: 150 },
  { id: 'role', label: 'Role', width: 1, minWidth: 100 },
];

// jsdom lays nothing out and has no pointer capture.
beforeEach(() => {
  vi.spyOn(HTMLTableElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, TABLE_WIDTH, 400),
  );
  Element.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const LONG_EMAIL = 'a.very.long.address.indeed@example.edu';

function People() {
  const columns = useTableColumns(COLUMNS);
  return (
    <>
      <Table aria-label="People" columns={columns}>
        <TableColumnHeader />
        <TableBody>
          <TableRow>
            <TableCell>An Operator</TableCell>
            <TableCell>{LONG_EMAIL}</TableCell>
            <TableCell>Staff</TableCell>
          </TableRow>
          <TableSkeletonRows rows={1} columns={COLUMNS.length} />
        </TableBody>
      </Table>
      <TableSkeleton columns={columns} label="Loading people" />
    </>
  );
}

function widths(table: Element | null | undefined): number[] {
  return Array.from(table?.querySelectorAll('col') ?? []).map((col) =>
    Number.parseFloat(col.style.width),
  );
}

function shownWidths() {
  return widths(screen.getByRole('table', { name: 'People' }));
}

function skeletonWidths() {
  return widths(screen.getByRole('status').querySelector('table'));
}

function handle(column: string) {
  return screen.getByRole('separator', { name: `Resize ${column} column` });
}

function drag(element: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(element, { button: 0, pointerId: 1, clientX: from });
  fireEvent.pointerMove(element, { pointerId: 1, clientX: to });
  fireEvent.pointerUp(element, { pointerId: 1, clientX: to });
}

it('widens a column and narrows the next by the same amount', () => {
  render(<People />);
  expect(shownWidths()).toEqual([40, 40, 20]);

  drag(handle('Name'), 400, 500);

  expect(shownWidths()).toEqual([50, 30, 20]);
});

it('stops a drag where either column reaches its minimum', () => {
  render(<People />);

  drag(handle('Name'), 400, 5000);
  expect(shownWidths()).toEqual([65, 15, 20]);

  drag(handle('Name'), 650, -5000);
  expect(shownWidths()).toEqual([10, 70, 20]);
});

it('resizes with the arrow keys, within the limits, and announces the width', async () => {
  render(<People />);
  const name = handle('Name');
  name.focus();

  await userEvent.keyboard('{ArrowRight}');
  expect(shownWidths()[0]).toBeGreaterThan(40);
  expect(name.getAttribute('aria-valuenow')).toBe('42');

  await userEvent.keyboard('{ArrowLeft>50/}');
  expect(shownWidths()).toEqual([10, 70, 20]);
  expect(name.getAttribute('aria-valuenow')).toBe('10');
});

it('gives the skeleton the same widths as the table', () => {
  render(<People />);

  expect(skeletonWidths()).toHaveLength(COLUMNS.length);
  expect(skeletonWidths()).toEqual(shownWidths());
});

it('keeps placeholder rows on the new widths after a resize', () => {
  render(<People />);

  drag(handle('Email'), 800, 850);

  expect(shownWidths()).toEqual([40, 45, 15]);
  expect(skeletonWidths()).toEqual([40, 45, 15]);
  // Rows inside the table have no widths of their own to disagree with its columns.
  const placeholder = screen
    .getByRole('table', { name: 'People' })
    .querySelector('tbody tr[aria-hidden="true"]');
  const cells = Array.from(placeholder?.querySelectorAll('td') ?? []);
  expect(cells).toHaveLength(COLUMNS.length);
  expect(cells.every((cell) => cell.style.width === '')).toBe(true);
});

it('offers the whole value of a cell that may be cut short', () => {
  render(<People />);

  const cell = screen.getByRole('cell', { name: LONG_EMAIL });
  expect(cell.classList.contains('truncate')).toBe(true);
  expect(cell.getAttribute('title')).toBe(LONG_EMAIL);
});
