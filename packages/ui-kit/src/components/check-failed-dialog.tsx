import * as React from 'react';

import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';

export interface CheckFailedDialogProps {
  /** What could not be checked. */
  title: string;
  /** Why the app needs the check before it opens. */
  description: string;
  /** What went wrong, and what the user can do about it. */
  children: React.ReactNode;
  onRetry: () => void;
}

/** Blocks the app when something it must know first could not be checked, and offers a retry. */
export function CheckFailedDialog({
  title,
  description,
  children,
  onRetry,
}: CheckFailedDialogProps) {
  return (
    <Dialog open>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <p>{children}</p>
      </DialogBody>
      <DialogFooter>
        <button
          type="button"
          className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={onRetry}
        >
          Retry
        </button>
      </DialogFooter>
    </Dialog>
  );
}
