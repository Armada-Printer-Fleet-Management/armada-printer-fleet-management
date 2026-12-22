import * as React from 'react';

import { parseGcode } from '../../slicing/jobs';
import type { SliceResult } from '../../slicing/types';
import { SlicerJobError } from '../../validation/violations';

const GCODE_EXTENSION = /\.gcode$/i;
const MODEL_EXTENSION = /\.(stl|obj)$/i;

/** The file types the import picker offers. */
export const GCODE_FILE_ACCEPT = '.gcode';

export type GcodeFileState =
  | { status: 'empty' }
  | { status: 'loading'; file: File; fraction: number }
  | { status: 'ready'; file: File; result: SliceResult }
  | { status: 'failed'; file: File; message: string };

/** Why a file cannot be imported as G-code, in words a person can act on, or nothing if it can. */
export function gcodeFileProblem(file: File): string | undefined {
  if (MODEL_EXTENSION.test(file.name)) {
    return 'This is a model file. Open it as a model, or import the G-code sliced from it.';
  }
  if (!GCODE_EXTENSION.test(file.name)) {
    return 'Only G-code files (.gcode) can be imported. Save the print from your slicer as plain G-code and try again.';
  }
  return undefined;
}

/** Imports one G-code file at a time. Importing another cancels a read still in progress. */
export function useGcodeFile() {
  const [state, setState] = React.useState<GcodeFileState>({ status: 'empty' });
  const current = React.useRef<AbortController | null>(null);

  React.useEffect(() => () => current.current?.abort(), []);

  const open = React.useCallback((file: File) => {
    current.current?.abort();
    const problem = gcodeFileProblem(file);
    if (problem) {
      current.current = null;
      setState({ status: 'failed', file, message: problem });
      return;
    }
    const job = new AbortController();
    current.current = job;
    setState({ status: 'loading', file, fraction: 0 });
    parseGcode(file, {
      signal: job.signal,
      onProgress: ({ fraction }) => {
        if (current.current === job)
          setState({ status: 'loading', file, fraction });
      },
    }).then(
      (result) => {
        if (current.current === job)
          setState({ status: 'ready', file, result });
      },
      (error: unknown) => {
        if (current.current !== job) return;
        setState({
          status: 'failed',
          file,
          message:
            error instanceof SlicerJobError
              ? error.message
              : 'The G-code could not be read. Try again, or save it again from your slicer.',
        });
      },
    );
  }, []);

  /** Closes the G-code, and cancels a read still in progress. */
  const clear = React.useCallback(() => {
    current.current?.abort();
    current.current = null;
    setState({ status: 'empty' });
  }, []);

  return { state, open, clear };
}
