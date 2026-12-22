import { GCODE_FILE_ACCEPT } from '../layers/use-gcode-file';
import { MODEL_FILE_ACCEPT } from '../model/use-model-file';
import type { SlicerButtonVariant } from './button-class';
import { FileButton } from './FileButton';

/** The file types the slicer opens: models, and G-code to see its layers. */
export const SLICER_FILE_ACCEPT = `${MODEL_FILE_ACCEPT},${GCODE_FILE_ACCEPT}`;

export interface OpenFileButtonProps {
  label: string;
  onFile: (file: File) => void;
  /** Primary for the screen's main action; secondary where a file is already open. */
  variant?: SlicerButtonVariant;
  className?: string;
}

/** A button that opens the system file picker for one STL, OBJ or G-code file. */
export function OpenFileButton(props: OpenFileButtonProps) {
  return <FileButton accept={SLICER_FILE_ACCEPT} {...props} />;
}
