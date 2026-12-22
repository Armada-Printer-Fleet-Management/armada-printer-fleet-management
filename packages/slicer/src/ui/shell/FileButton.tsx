import { UploadIcon } from '@armada/ui-kit';
import * as React from 'react';

import { slicerButtonClass, type SlicerButtonVariant } from './button-class';

export interface FileButtonProps {
  label: string;
  /** The file types the picker offers, as an input's accept attribute. */
  accept: string;
  onFile: (file: File) => void;
  variant?: SlicerButtonVariant;
  className?: string;
}

/** A button that opens the system file picker for one file. */
export function FileButton({
  label,
  accept,
  onFile,
  variant = 'primary',
  className,
}: FileButtonProps) {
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
        accept={accept}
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
