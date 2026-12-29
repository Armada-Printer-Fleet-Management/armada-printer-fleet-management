import { LayersIcon } from '@armada/ui-kit';

import { OpenFileButton } from '../shell/OpenFileButton';
import type { GcodeFileState } from './use-gcode-file';

const PERCENT = 100;

export interface GcodeStatusProps {
  state: GcodeFileState;
  onFile: (file: File) => void;
  /** The open model's file name, when the layer view is waiting for it to be sliced. */
  modelName?: string;
}

/**
 * What the layer view says when it has no layers to show: how to import G-code, how far a read has
 * got, or why a file could not be read and what to do next. Shows nothing once the print is ready.
 */
export function GcodeStatus({ state, onFile, modelName }: GcodeStatusProps) {
  if (state.status === 'ready') return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <div className="pointer-events-auto grid max-w-sm justify-items-center gap-3 rounded-lg border border-border bg-card p-6 text-center shadow-sm">
        {/* BIG TODO: once slicing runs here, Slice shows its progress and layers in place of this. */}
        {state.status === 'empty' && modelName && (
          <>
            <LayersIcon className="size-8 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">
              {modelName} is not sliced yet
            </h2>
            <p className="text-sm text-muted-foreground">
              Slicing here is not available yet. Open G-code sliced from this
              model to see its layers; it replaces the model.
            </p>
            <OpenFileButton label="Open G-code" onFile={onFile} />
          </>
        )}
        {state.status === 'empty' && !modelName && (
          <>
            <LayersIcon className="size-8 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">
              See a print layer by layer
            </h2>
            <p className="text-sm text-muted-foreground">
              Open a G-code file to step through its layers and moves.
            </p>
            <OpenFileButton label="Open G-code" onFile={onFile} />
          </>
        )}
        {state.status === 'loading' && (
          <p
            role="status"
            className="flex items-center gap-3 text-sm text-foreground"
          >
            <span
              aria-hidden="true"
              className="size-5 shrink-0 animate-spin rounded-full border-2 border-border border-t-primary motion-reduce:animate-none"
            />
            Reading {state.file.name}… {Math.round(state.fraction * PERCENT)} %
          </p>
        )}
        {state.status === 'failed' && (
          <>
            <h2 className="text-lg font-semibold text-foreground">
              {state.file.name} could not be read
            </h2>
            <p role="alert" className="text-sm text-foreground">
              {state.message}
            </p>
            <OpenFileButton label="Choose another file" onFile={onFile} />
          </>
        )}
      </div>
    </div>
  );
}
