import { cn, PrinterIcon } from '@armada/ui-kit';
import * as React from 'react';

import type { BuildVolume } from '../viewport/scene';

const millimetres = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});
const chipClass =
  'inline-flex h-10 min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm text-foreground';

export interface PrinterTypeOption {
  /** Unique among the options, such as the printer model's name. */
  value: string;
  /** The printer model as people know it. */
  name: string;
  buildVolume: BuildVolume;
}

export interface PrinterTypePickerProps {
  options: readonly PrinterTypeOption[];
  value: string | undefined;
  onValueChange: (value: string) => void;
  className?: string;
}

/** "220 × 220 × 250 mm": width, depth and height of a build volume. */
export function formatBuildVolume({ widthMm, depthMm, heightMm }: BuildVolume) {
  return `${millimetres.format(widthMm)} × ${millimetres.format(depthMm)} × ${millimetres.format(heightMm)} mm`;
}

function optionLabel(option: PrinterTypeOption) {
  return `${option.name} · ${formatBuildVolume(option.buildVolume)}`;
}

/**
 * The printer type the model is placed for, with its build volume. A plain chip when there is only
 * one type; a picker when the fleet has several.
 */
export function PrinterTypePicker({
  options,
  value,
  onValueChange,
  className,
}: PrinterTypePickerProps) {
  const id = React.useId();
  const selected = options.find((option) => option.value === value);
  if (options.length <= 1) {
    const label = selected ? optionLabel(selected) : 'No printer';
    return (
      <span className={cn(chipClass, className)}>
        <PrinterIcon className="size-4 shrink-0" />
        <span className="sr-only">Printer: </span>
        <span className="truncate" title={label}>
          {label}
        </span>
      </span>
    );
  }
  // The select fills the whole box, under the icon, so a click anywhere on it opens the list and
  // its focus ring goes round the icon too.
  return (
    <span className={cn('relative inline-flex h-10 min-w-0', className)}>
      <PrinterIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground" />
      <label htmlFor={id} className="sr-only">
        Printer
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className="h-full w-full min-w-0 cursor-pointer truncate rounded-lg border border-border bg-background pr-2 pl-9 text-sm text-foreground hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {optionLabel(option)}
          </option>
        ))}
      </select>
    </span>
  );
}
