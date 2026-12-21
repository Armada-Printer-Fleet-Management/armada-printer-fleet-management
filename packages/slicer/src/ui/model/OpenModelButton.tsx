import { UploadIcon } from '@armada/ui-kit';
import * as React from 'react';

import {
  slicerButtonClass,
  type SlicerButtonVariant,
} from '../shell/button-class';
import { MODEL_FILE_ACCEPT } from './use-model-file';

export interface OpenModelButtonProps {
  label: string;
  onFile: (file: File) => void;
  /** Primary for the screen's main action; secondary where a model is already open. */
  variant?: SlicerButtonVariant;
  className?: string;
}

/** A button that opens the system file picker for one STL or OBJ model. */
export function OpenModelButton({
  label,
  onFile,
  variant = 'primary',
  className,
}: OpenModelButtonProps) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={slicerButtonClass(variant, className)}
      >
        <UploadIcon className="size-4" />
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept={MODEL_FILE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // Cleared so choosing the same file again still opens it.
          event.currentTarget.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
