import type * as React from 'react';

import { cn } from '../lib/utils';

export type StatTileTone = 'default' | 'accent';

const TONE_CLASSES: Record<
  StatTileTone,
  { tile: string; label: string; value: string }
> = {
  default: {
    tile: 'bg-secondary',
    label: 'text-muted-foreground',
    value: 'text-foreground',
  },
  accent: {
    tile: 'bg-accent',
    label: 'text-accent-foreground',
    value: 'text-accent-foreground',
  },
};

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  /** Accent for the one or two figures that matter most among their neighbours. */
  tone?: StatTileTone;
  className?: string;
}

/** One figure and what it measures, such as a layer's height. Place tiles inside a `<dl>`. */
export function StatTile({
  label,
  value,
  tone = 'default',
  className,
}: StatTileProps) {
  const classes = TONE_CLASSES[tone];
  return (
    <div
      className={cn('grid gap-1 rounded-lg px-3 py-2', classes.tile, className)}
    >
      <dt className={cn('text-sm', classes.label)}>{label}</dt>
      <dd className={cn('font-mono text-xl font-semibold', classes.value)}>
        {value}
      </dd>
    </div>
  );
}
