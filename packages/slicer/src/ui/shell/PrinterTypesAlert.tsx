import { type RequestFailure, requestFailureMessage } from '@armada/ui-kit';

import { slicerButtonClass } from './button-class';

export interface PrinterTypesAlertProps {
  failure: RequestFailure;
  onRetry: () => void;
}

/** Says the printers could not be loaded, over the top of the 3D view, with a way to retry. */
export function PrinterTypesAlert({
  failure,
  onRetry,
}: PrinterTypesAlertProps) {
  return (
    <div
      role="alert"
      className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-card px-4 py-2 shadow-sm"
    >
      <p className="text-sm text-foreground">
        The printers could not be loaded, so the bed is not shown.{' '}
        {requestFailureMessage(failure)}
      </p>
      <button type="button" onClick={onRetry} className={slicerButtonClass()}>
        Retry
      </button>
    </div>
  );
}
