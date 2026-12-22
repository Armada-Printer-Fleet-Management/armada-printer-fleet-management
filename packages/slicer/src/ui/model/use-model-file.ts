import * as React from 'react';

import { SlicerJobError } from '../../validation/violations';
import { type LoadedModel, loadModel } from './load-model';

const MODEL_EXTENSION = /\.(stl|obj)$/i;
// Plain .gcode opens in Layers instead; these compressed forms cannot be read here at all.
const COMPRESSED_GCODE_EXTENSION = /\.(bgcode|cgcode)$/i;

/** The file types the open-model picker offers. */
export const MODEL_FILE_ACCEPT = '.stl,.obj';

export type ModelFileState =
  | { status: 'empty' }
  | { status: 'loading'; file: File }
  | { status: 'ready'; file: File; model: LoadedModel }
  | { status: 'failed'; file: File; message: string };

/** Why a file cannot be opened as a model, in words a person can act on, or nothing if it can. */
export function modelFileProblem(file: File): string | undefined {
  if (COMPRESSED_GCODE_EXTENSION.test(file.name)) {
    return 'This is compressed G-code, which cannot be read here. Save the print from your slicer as plain G-code (.gcode), or open the STL or OBJ model it was sliced from.';
  }
  if (!MODEL_EXTENSION.test(file.name)) {
    return 'Only STL and OBJ models can be opened here. Export the model as STL or OBJ and try again.';
  }
  return undefined;
}

/** Opens one STL or OBJ at a time. Opening another replaces it; a slower earlier read is ignored. */
export function useModelFile() {
  const [state, setState] = React.useState<ModelFileState>({ status: 'empty' });
  const latest = React.useRef(0);

  const open = React.useCallback((file: File) => {
    const request = ++latest.current;
    const problem = modelFileProblem(file);
    if (problem) {
      setState({ status: 'failed', file, message: problem });
      return;
    }
    setState({ status: 'loading', file });
    loadModel(file).then(
      (model) => {
        if (request === latest.current)
          setState({ status: 'ready', file, model });
      },
      (error: unknown) => {
        if (request !== latest.current) return;
        setState({
          status: 'failed',
          file,
          message:
            error instanceof SlicerJobError
              ? error.message
              : 'The model could not be opened. Try again, or export it again as STL or OBJ.',
        });
      },
    );
  }, []);

  /** Closes the model, and ignores a read still in progress. */
  const clear = React.useCallback(() => {
    latest.current++;
    setState({ status: 'empty' });
  }, []);

  return { state, open, clear };
}
