import type { RequestFailure } from '@armada/ui-kit';
import { useCallback, useEffect, useState } from 'react';

import type { PrinterTypeOption } from './PrinterTypePicker';

/** The parts of a printer type the slicer reads; each app's generated message has them. */
export interface PrinterTypeSource {
  model: string;
  capabilities?: {
    buildVolumeXMm: number;
    buildVolumeYMm: number;
    buildVolumeZMm: number;
  };
}

export type PrinterTypesState =
  | { kind: 'loading' }
  | { kind: 'failed'; failure: RequestFailure }
  | { kind: 'loaded'; options: PrinterTypeOption[] };

export function printerTypeOption(type: PrinterTypeSource): PrinterTypeOption {
  return {
    value: type.model,
    name: type.model,
    buildVolume: {
      widthMm: type.capabilities?.buildVolumeXMm ?? 0,
      depthMm: type.capabilities?.buildVolumeYMm ?? 0,
      heightMm: type.capabilities?.buildVolumeZMm ?? 0,
    },
  };
}

/**
 * Loads the printer types for the picker. Each app passes how it reaches the server and how it
 * names a failure; both must be stable, such as module-level functions.
 */
export function usePrinterTypes(
  list: () => Promise<{ printerTypes: readonly PrinterTypeSource[] }>,
  classify: (error: unknown) => RequestFailure,
) {
  const [state, setState] = useState<PrinterTypesState>({ kind: 'loading' });
  const load = useCallback(() => {
    list().then(
      ({ printerTypes }) =>
        setState({
          kind: 'loaded',
          options: printerTypes.map(printerTypeOption),
        }),
      (error: unknown) =>
        setState({ kind: 'failed', failure: classify(error) }),
    );
  }, [list, classify]);
  useEffect(load, [load]);
  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    load();
  }, [load]);
  return { state, retry };
}
