import type * as React from 'react';

export interface ModelSettingsProps {
  /** The printer the model is placed for: the page's picker, or its loading state. */
  printer: React.ReactNode;
}

/**
 * The left panel in the Model stage: everything about the model that can still change before it
 * is sliced. BIG TODO: only the printer so far; placement and print settings join it here.
 */
export function ModelSettings({ printer }: ModelSettingsProps) {
  return (
    <div className="grid gap-4 p-4">
      <h2 className="text-lg font-semibold text-foreground">Model settings</h2>
      <div className="grid gap-2">
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          Printer
        </span>
        {printer}
      </div>
    </div>
  );
}
