export interface TableColumn {
  id: string;
  label: string;
  /** Starting share of the table's width, relative to the other columns. */
  width: number;
  /** The narrowest the column may get, in pixels. */
  minWidth: number;
}

/** A table's columns and their current widths, from useTableColumns. */
export interface TableColumnSizing {
  columns: readonly TableColumn[];
  /** Percentages of the table's width, in column order. They add up to 100. */
  widths: readonly number[];
  setWidths: (widths: readonly number[]) => void;
}

/** Each column's starting width as a percentage of the table. */
export function startingWidths(columns: readonly TableColumn[]): number[] {
  const total = columns.reduce((sum, column) => sum + column.width, 0);
  return columns.map((column) => (column.width / total) * 100);
}

export interface ColumnResize {
  columns: readonly TableColumn[];
  widths: readonly number[];
  /** The column to widen; the one after it gives up the same width. */
  index: number;
  /** Pixels to widen by; negative narrows. */
  delta: number;
  /** The table's width on screen, in pixels. */
  tableWidth: number;
}

/** The widths after a resize that stops where either column reaches its minimum. */
export function resizeColumns({
  columns,
  widths,
  index,
  delta,
  tableWidth,
}: ColumnResize): readonly number[] {
  const column = columns[index];
  const next = columns[index + 1];
  const width = widths[index];
  const nextWidth = widths[index + 1];
  if (
    !column ||
    !next ||
    width === undefined ||
    nextWidth === undefined ||
    tableWidth <= 0
  ) {
    return widths;
  }
  const percent = (pixels: number) => (pixels / tableWidth) * 100;
  const both = width + nextWidth;
  const least = percent(column.minWidth);
  const most = both - percent(next.minWidth);
  // No room to trade: the table is narrower than these two minimums allow.
  if (most < least) return widths;
  const resized = Math.min(most, Math.max(least, width + percent(delta)));
  return widths.map((current, position) => {
    if (position === index) return resized;
    if (position === index + 1) return both - resized;
    return current;
  });
}

/** The narrowest the whole table may be, in pixels, before a column drops below its minimum. */
export function tableMinWidth({
  columns,
  widths,
}: Pick<TableColumnSizing, 'columns' | 'widths'>): number {
  const needed = columns.map((column, index) => {
    const width = widths[index];
    return width ? (column.minWidth / width) * 100 : 0;
  });
  // Rounded down so a column resting on its minimum does not make the table scroll by a hair.
  return Math.floor(Math.max(0, ...needed));
}
