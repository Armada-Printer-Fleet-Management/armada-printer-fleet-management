// @vitest-environment jsdom

import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './table';

afterEach(cleanup);

function renderTable(props: {
  tableRef?: React.Ref<HTMLTableElement>;
  tableClassName?: string;
  cellClassName?: string;
}) {
  render(
    <Table
      ref={props.tableRef}
      aria-label="People"
      className={props.tableClassName}
    >
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className={props.cellClassName}>An Operator</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
}

it('renders native table semantics with column headers', () => {
  renderTable({});

  const table = screen.getByRole('table', { name: 'People' });
  expect(table.tagName).toBe('TABLE');
  const header = screen.getByRole('columnheader', { name: 'Name' });
  expect(header.getAttribute('scope')).toBe('col');
  expect(screen.getByRole('cell', { name: 'An Operator' })).toBeTruthy();
});

it('merges a caller className, letting a conflicting utility win', () => {
  renderTable({ tableClassName: 'text-base', cellClassName: 'px-2 italic' });

  const table = screen.getByRole('table');
  expect(table.classList.contains('text-base')).toBe(true);
  expect(table.classList.contains('text-sm')).toBe(false);
  const cell = screen.getByRole('cell');
  expect(cell.classList.contains('px-2')).toBe(true);
  expect(cell.classList.contains('px-4')).toBe(false);
  expect(cell.classList.contains('italic')).toBe(true);
  expect(cell.classList.contains('py-3')).toBe(true);
});

it('forwards its ref to the table element', () => {
  const ref = React.createRef<HTMLTableElement>();
  renderTable({ tableRef: ref });

  expect(ref.current).toBeInstanceOf(HTMLTableElement);
});

function renderRow(onActivate?: () => void, cell: React.ReactNode = 'Bo') {
  render(
    <Table aria-label="People">
      <TableBody>
        <TableRow onActivate={onActivate}>
          <TableCell>{cell}</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  return screen.getByRole('row');
}

it('activates a clickable row once when any part of it is clicked', async () => {
  const onActivate = vi.fn();
  renderRow(onActivate);

  await userEvent.click(screen.getByText('Bo'));

  expect(onActivate).toHaveBeenCalledOnce();
});

it('leaves a row without a handler plain', () => {
  const row = renderRow();

  expect(row.hasAttribute('tabindex')).toBe(false);
  expect(row.className).not.toContain('cursor-pointer');
  expect(row.className).not.toContain('hover:');
});

it('does not activate the row from a button inside it', async () => {
  const onActivate = vi.fn();
  const onPress = vi.fn();
  renderRow(
    onActivate,
    <button type="button" onClick={onPress}>
      Suspend
    </button>,
  );

  const button = screen.getByRole('button', { name: 'Suspend' });
  await userEvent.click(button);
  button.focus();
  await userEvent.keyboard('{Enter}');

  expect(onPress).toHaveBeenCalledTimes(2);
  expect(onActivate).not.toHaveBeenCalled();
});

function renderCell(error?: string) {
  render(
    <Table aria-label="People">
      <TableBody>
        <TableRow>
          <TableCell error={error}>bo@example.edu</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  return screen.getByRole('cell');
}

it('shows what is wrong with a cell in place of its contents', () => {
  const cell = renderCell('No email');

  expect(cell.textContent).toBe('No email');
  expect(screen.getByText('No email').classList.contains('bg-error-tint')).toBe(
    true,
  );
});

it('shows the contents of a cell with no error unchanged', () => {
  const cell = renderCell();

  expect(cell.innerHTML).toBe('bo@example.edu');
});
