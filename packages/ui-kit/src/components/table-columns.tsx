import * as React from 'react';

import {
  resizeColumns,
  startingWidths,
  type TableColumn,
  type TableColumnSizing,
} from '../lib/table-columns';
import { TableColumnsContext, TableHead, TableHeader, TableRow } from './table';

const KEYBOARD_STEP = 16;

/**
 * Holds the widths of a table's columns. Call it in the component that outlives the table, so the
 * widths a person set survive paging and loading. The columns must not change between renders.
 */
function useTableColumns(columns: readonly TableColumn[]): TableColumnSizing {
  const [widths, setWidths] = React.useState<readonly number[]>(() =>
    startingWidths(columns),
  );
  return { columns, widths, setWidths };
}

function tableWidthAround(element: HTMLElement): number {
  return element.closest('table')?.getBoundingClientRect().width ?? 0;
}

interface ResizeHandleProps {
  sizing: TableColumnSizing;
  index: number;
  label: string;
}

function ResizeHandle({ sizing, index, label }: ResizeHandleProps) {
  const { columns, widths, setWidths } = sizing;
  // Where the drag began. Each move is measured from here, so limits never make it drift from
  // the pointer.
  const drag = React.useRef<{
    x: number;
    widths: readonly number[];
    tableWidth: number;
  } | null>(null);

  const width = widths[index] ?? 0;
  const nextWidth = widths[index + 1] ?? 0;

  const endDrag = () => {
    drag.current = null;
  };

  return (
    // The ARIA window splitter: a separator that takes focus and has a value is a control, which
    // the rules below do not know.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      aria-valuemin={0}
      aria-valuemax={Math.round(width + nextWidth)}
      aria-valuenow={Math.round(width)}
      aria-valuetext={`${Math.round(width)}% of the table`}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="group absolute inset-y-0 -right-3 z-10 flex w-6 cursor-col-resize touch-none items-center justify-center select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-foreground"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          x: event.clientX,
          widths,
          tableWidth: tableWidthAround(event.currentTarget),
        };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        setWidths(
          resizeColumns({
            columns,
            widths: drag.current.widths,
            index,
            delta: event.clientX - drag.current.x,
            tableWidth: drag.current.tableWidth,
          }),
        );
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        // The arrows would otherwise scroll the table sideways too.
        event.preventDefault();
        setWidths(
          resizeColumns({
            columns,
            widths,
            index,
            delta: event.key === 'ArrowRight' ? KEYBOARD_STEP : -KEYBOARD_STEP,
            tableWidth: tableWidthAround(event.currentTarget),
          }),
        );
      }}
    >
      <span className="h-4 w-px bg-primary-foreground group-hover:h-6 group-hover:w-0.5" />
    </div>
  );
}

/** The header of a Table given columns: their labels, with a handle between each pair. */
const TableColumnHeader = React.forwardRef<
  HTMLTableSectionElement,
  Omit<React.HTMLAttributes<HTMLTableSectionElement>, 'children'>
>((props, ref) => {
  const sizing = React.useContext(TableColumnsContext);
  if (!sizing) {
    throw new Error('TableColumnHeader needs a Table with columns');
  }
  return (
    <TableHeader ref={ref} {...props}>
      <TableRow>
        {sizing.columns.map((column, index) => (
          // Named by its label alone, or the handle's name would be read as part of it. It must
          // not clip, because the handle straddles the edge.
          <TableHead
            key={column.id}
            aria-label={column.label}
            className="relative overflow-visible"
          >
            <span className="block truncate" title={column.label}>
              {column.label}
            </span>
            {index < sizing.columns.length - 1 && (
              <ResizeHandle
                sizing={sizing}
                index={index}
                label={column.label}
              />
            )}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
});
TableColumnHeader.displayName = 'TableColumnHeader';

export { TableColumnHeader, useTableColumns };
