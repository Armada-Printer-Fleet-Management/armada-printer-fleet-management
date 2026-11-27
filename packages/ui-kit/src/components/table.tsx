import * as React from 'react';

import { tableMinWidth, type TableColumnSizing } from '../lib/table-columns';
import { cn } from '../lib/utils';
import { Badge, BadgeTone } from './badge';

/** The columns of the Table around a part, or null when its widths follow its contents. */
const TableColumnsContext = React.createContext<TableColumnSizing | null>(null);

interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  /**
   * Fixed columns from useTableColumns. Long contents are cut with an ellipsis, so widths no
   * longer depend on the rows. Without it, widths follow the contents.
   */
  columns?: TableColumnSizing;
  /** Classes for the bordered box around the table, such as a height limit; it scrolls inside. */
  containerClassName?: string;
}

// A thin, themed scrollbar for the table.
const SCROLLBAR_CLASS = [
  'supports-[selector(::-webkit-scrollbar)]:[scrollbar-width:auto]',
  'supports-[selector(::-webkit-scrollbar)]:[scrollbar-color:auto]',
  '[&::-webkit-scrollbar]:size-2.5',
  '[&::-webkit-scrollbar:vertical]:[background:linear-gradient(to_bottom,var(--color-primary)_2.5rem,var(--color-border)_2.5rem,var(--color-border)_calc(2.5rem+1px),transparent_calc(2.5rem+1px))]',
  '[&::-webkit-scrollbar-track:vertical]:mt-[calc(2.5rem+1px)]',
  '[&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-corner]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full',
  '[&::-webkit-scrollbar-thumb]:bg-border',
  '[&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground',
];

const Table = React.forwardRef<HTMLTableElement, TableProps>(
  (
    { className, containerClassName, columns, style, children, ...props },
    ref,
  ) => (
    // The inner box scrolls, so a wide or tall table never stretches the page around it. The
    // outer box owns the rounded corners and clips to them: a box does not clip its own
    // scrollbar, so without it the coloured top of the scrollbar squares off the corner.
    <div
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-lg border border-border bg-card',
        containerClassName,
      )}
    >
      <div className={cn('min-h-0 overflow-auto', SCROLLBAR_CLASS)}>
        <table
          ref={ref}
          className={cn(
            'w-full caption-bottom text-sm text-card-foreground',
            columns && 'table-fixed',
            className,
          )}
          style={
            columns ? { minWidth: tableMinWidth(columns), ...style } : style
          }
          {...props}
        >
          {columns && (
            <colgroup>
              {columns.columns.map((column, index) => (
                <col
                  key={column.id}
                  style={{ width: `${columns.widths[index] ?? 0}%` }}
                />
              ))}
            </colgroup>
          )}
          <TableColumnsContext.Provider value={columns ?? null}>
            {children}
          </TableColumnsContext.Provider>
        </table>
      </div>
    </div>
  ),
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      'bg-primary text-primary-foreground [&_tr]:border-b',
      className,
    )}
    {...props}
  />
));
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('[&_tr:last-child]:border-0', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  /** Makes the whole row a control: called on a click, or Enter or Space while it has focus. */
  onActivate?: () => void;
}

const INNER_CONTROLS =
  'a, button, input, select, textarea, label, summary, [role="button"], [role="checkbox"], [role="link"], [role="menuitem"], [role="switch"]';

function fromInnerControl(target: EventTarget): boolean {
  return target instanceof Element && target.closest(INNER_CONTROLS) !== null;
}

const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(
  ({ className, onActivate, onClick, onKeyDown, ...props }, ref) => (
    <tr
      ref={ref}
      tabIndex={onActivate ? 0 : undefined}
      className={cn(
        'border-b border-border',
        onActivate &&
          'cursor-pointer hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || fromInnerControl(event.target)) return;
        onActivate?.();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!onActivate || event.defaultPrevented) return;
        // Keys pressed inside the row belong to whatever has focus there.
        if (event.target !== event.currentTarget) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        // Space would otherwise scroll the table.
        event.preventDefault();
        onActivate();
      }}
      {...props}
    />
  ),
);
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, scope = 'col', ...props }, ref) => (
  <th
    ref={ref}
    scope={scope}
    className={cn(
      'h-10 px-4 text-left align-middle font-semibold whitespace-nowrap',
      className,
    )}
    {...props}
  />
));
TableHead.displayName = 'TableHead';

interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  /** What is wrong with the value, such as 'No email'. Shown in place of the contents. */
  error?: string;
}

/** The contents as one string, or undefined when they are more than text. */
function plainText(children: React.ReactNode): string | undefined {
  const parts = React.Children.toArray(children);
  const isText = parts.every(
    (part) => typeof part === 'string' || typeof part === 'number',
  );
  return isText && parts.length > 0 ? parts.join('') : undefined;
}

const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, error, children, ...props }, ref) => {
    const fixed = React.useContext(TableColumnsContext) !== null;
    return (
      <td
        ref={ref}
        // The height is a minimum that text, a badge and a skeleton bar all fit, so rows keep
        // their height whichever they hold.
        className={cn(
          'h-12 px-4 py-3 align-middle',
          fixed && 'truncate',
          className,
        )}
        // A fixed column can cut its contents short, so hovering shows them whole.
        title={fixed ? (error ?? plainText(children)) : undefined}
        {...props}
      >
        {error ? <Badge tone={BadgeTone.ERROR}>{error}</Badge> : children}
      </td>
    );
  },
);
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn('py-3 text-sm', className)} {...props} />
));
TableCaption.displayName = 'TableCaption';

export {
  Table,
  type TableProps,
  TableBody,
  TableCaption,
  TableCell,
  type TableCellProps,
  TableColumnsContext,
  TableHead,
  TableHeader,
  TableRow,
  type TableRowProps,
};
