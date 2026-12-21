import * as React from 'react';

import { cn } from '../lib/utils';

// The component owns these, so a caller cannot silently replace them and lose onFiles.
type OwnedDragHandlers =
  'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop';

export interface FileDropTargetProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  OwnedDragHandlers
> {
  /** Called with the files dropped anywhere inside. */
  onFiles: (files: File[]) => void;
  /** Shown over the content while files are dragged over it, such as "Drop to open the model". */
  message: React.ReactNode;
  disabled?: boolean;
}

function carriesFiles(event: React.DragEvent) {
  return event.dataTransfer.types.includes('Files');
}

/**
 * Accepts files dropped anywhere over its content, and says so while they are dragged over it.
 * Dropping is a pointer shortcut only: always pair it with a button that opens a file picker.
 */
const FileDropTarget = React.forwardRef<HTMLDivElement, FileDropTargetProps>(
  (
    { onFiles, message, disabled = false, className, children, ...props },
    ref,
  ) => {
    // Entering a child fires dragenter before the parent's dragleave, so count instead of toggling.
    const depth = React.useRef(0);
    const [over, setOver] = React.useState(false);

    function leave() {
      depth.current = 0;
      setOver(false);
    }

    return (
      <div
        ref={ref}
        className={cn('relative', className)}
        onDragEnter={(event) => {
          if (disabled || !carriesFiles(event)) return;
          event.preventDefault();
          depth.current += 1;
          setOver(true);
        }}
        onDragOver={(event) => {
          if (!carriesFiles(event)) return;
          // Without this the browser opens the file and leaves the app, even while disabled.
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        }}
        onDragLeave={() => {
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setOver(false);
        }}
        onDrop={(event) => {
          if (!carriesFiles(event)) return;
          event.preventDefault();
          leave();
          if (disabled) return;
          const files = Array.from(event.dataTransfer.files);
          if (files.length > 0) onFiles(files);
        }}
        {...props}
      >
        {children}
        {over && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center border-2 border-dashed border-primary bg-background">
            <p className="rounded-lg bg-card px-4 py-3 text-base font-semibold text-foreground shadow-sm">
              {message}
            </p>
          </div>
        )}
      </div>
    );
  },
);
FileDropTarget.displayName = 'FileDropTarget';

export { FileDropTarget };
