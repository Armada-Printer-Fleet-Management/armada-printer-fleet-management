import { FileIcon } from '@armada/ui-kit';

import { OpenModelButton } from './OpenModelButton';
import type { ModelFileState } from './use-model-file';

export interface ModelStatusProps {
  state: ModelFileState;
  onFile: (file: File) => void;
}

/**
 * What the 3D view says when it has no model to show: how to open one, that one is opening, or why
 * one could not be opened and what to do next. Shows nothing once a model is ready.
 */
export function ModelStatus({ state, onFile }: ModelStatusProps) {
  if (state.status === 'ready') return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <div className="pointer-events-auto grid max-w-sm justify-items-center gap-3 rounded-lg border border-border bg-card p-6 text-center shadow-sm">
        {state.status === 'empty' && (
          <>
            <FileIcon className="size-8 text-muted-foreground" />
            <h2 className="text-lg font-semibold text-foreground">
              Open a model
            </h2>
            <p className="text-sm text-muted-foreground">
              Choose an STL or OBJ file, or drop one anywhere on this page.
            </p>
            <OpenModelButton label="Open a model" onFile={onFile} />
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
            Opening {state.file.name}…
          </p>
        )}
        {state.status === 'failed' && (
          <>
            <h2 className="text-lg font-semibold text-foreground">
              {state.file.name} could not be opened
            </h2>
            <p role="alert" className="text-sm text-foreground">
              {state.message}
            </p>
            <OpenModelButton label="Choose another file" onFile={onFile} />
          </>
        )}
      </div>
    </div>
  );
}
