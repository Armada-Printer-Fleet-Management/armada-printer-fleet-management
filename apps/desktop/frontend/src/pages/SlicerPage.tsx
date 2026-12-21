import { SlicerFeature, SlicerFeatureProvider } from '@armada/slicer/react';
import {
  ModelInfo,
  ModelStatus,
  OpenModelButton,
  PrinterTypePicker,
  PrinterTypesAlert,
  SlicerShell,
  SlicerViewport,
  ViewToolbar,
  type SlicerViewportHandle,
  useModelFile,
  usePrinterTypes,
} from '@armada/slicer/ui';
import { FileDropTarget, FileIcon, type RequestFailure } from '@armada/ui-kit';
import { useRef, useState } from 'react';

import { listPrinterTypes } from '../ipc/printer';
import { routePaths } from '../routes';

// Staff review submitted prints and work out why prints failed; students use the web app.
const SUPPORTED_FEATURES = [
  SlicerFeature.REVIEW,
  SlicerFeature.FAILURE_DIAGNOSIS,
] as const;

// The backend's exception class name arrives as the error's name.
function classifyFailure(error: unknown): RequestFailure {
  if (!(error instanceof Error)) return 'other';
  if (error.name === 'SignInRequired') return 'signed-out';
  if (error.name === 'Unavailable' || error.name === 'ServerNotConfigured') {
    return 'unreachable';
  }
  return 'other';
}

/** Where staff open a model and inspect it on the printer's bed. */
export function SlicerPage() {
  const { state: file, open } = useModelFile();
  const { state: printers, retry } = usePrinterTypes(
    listPrinterTypes,
    classifyFailure,
  );
  const [chosenPrinter, setChosenPrinter] = useState<string>();
  const [buildVolumeVisible, setBuildVolumeVisible] = useState(true);
  const [crossSection, setCrossSection] = useState<number>();
  const viewport = useRef<SlicerViewportHandle>(null);

  const options = printers.kind === 'loaded' ? printers.options : [];
  const printer =
    options.find((option) => option.value === chosenPrinter) ?? options[0];
  const model = file.status === 'ready' ? file.model : undefined;

  return (
    <SlicerFeatureProvider supported={SUPPORTED_FEATURES}>
      <FileDropTarget
        className="h-full"
        message="Drop to open the model"
        onFiles={([first]) => {
          if (first) open(first);
        }}
      >
        <SlicerShell
          mainLandmark={false}
          header={
            <>
              <h1 className="shrink-0 text-xl font-semibold text-foreground">
                {routePaths.slicer.label}
              </h1>
              {file.status !== 'empty' && (
                <>
                  <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
                    <FileIcon className="size-4 shrink-0" />
                    <span
                      className="truncate font-semibold"
                      title={file.file.name}
                    >
                      {file.file.name}
                    </span>
                  </span>
                  <OpenModelButton
                    label="Replace model"
                    variant="secondary"
                    onFile={open}
                    className="shrink-0"
                  />
                </>
              )}
              <span className="ml-auto flex min-w-0 shrink items-center">
                {printers.kind === 'loaded' && (
                  <PrinterTypePicker
                    options={options}
                    value={printer?.value}
                    onValueChange={setChosenPrinter}
                  />
                )}
                {printers.kind === 'loading' && (
                  <span role="status" className="text-sm text-muted-foreground">
                    Loading printers…
                  </span>
                )}
              </span>
            </>
          }
        >
          <SlicerViewport
            ref={viewport}
            label={
              file.status === 'ready'
                ? `3D view of ${file.file.name}`
                : '3D view of the bed'
            }
            buildVolume={printer?.buildVolume}
            model={model}
            buildVolumeVisible={buildVolumeVisible}
            crossSection={crossSection}
          >
            {printers.kind === 'failed' && (
              <PrinterTypesAlert failure={printers.failure} onRetry={retry} />
            )}
            <ModelStatus state={file} onFile={open} />
            <div className="absolute bottom-4 left-4">
              <ViewToolbar
                onFit={() => viewport.current?.fit()}
                buildVolumeVisible={buildVolumeVisible}
                onBuildVolumeVisibleChange={setBuildVolumeVisible}
                crossSection={crossSection}
                onCrossSectionChange={setCrossSection}
                hasModel={model !== undefined}
              />
            </div>
            {model && (
              <div className="absolute right-4 bottom-4">
                <ModelInfo model={model} />
              </div>
            )}
          </SlicerViewport>
        </SlicerShell>
      </FileDropTarget>
    </SlicerFeatureProvider>
  );
}
