import { SlicerFeature, SlicerFeatureProvider } from '@armada/slicer/react';
import {
  GcodeStatus,
  LayerSlider,
  ModelInfo,
  ModelSettings,
  ModelStatus,
  MoveSlider,
  OpenFileButton,
  PrinterTypePicker,
  PrinterTypesAlert,
  PrintSummary,
  SlicerShell,
  SlicerViewport,
  slicerViewportLabel,
  StageIndicator,
  SubmissionPanel,
  ViewOptions,
  ViewToolbar,
  type SlicerViewportHandle,
  useLayerView,
  usePrinterTypes,
  useSlicerPipeline,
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

/**
 * Where staff prepare a print, in stages: open a model and slice it, check its layers, then
 * review and submit it. Opening G-code skips straight to the layers. One file is open at a time.
 */
export function SlicerPage() {
  const pipeline = useSlicerPipeline();
  const { model: file, gcode, print, stage, view } = pipeline;
  const layers = useLayerView(print?.toolpaths);
  const { state: printers, retry } = usePrinterTypes(
    listPrinterTypes,
    classifyFailure,
  );
  const [chosenPrinter, setChosenPrinter] = useState<string>();
  const [buildVolumeVisible, setBuildVolumeVisible] = useState(true);
  const [crossSection, setCrossSection] = useState<number>();
  const [edgesVisible, setEdgesVisible] = useState(true);
  const [ghostVisible, setGhostVisible] = useState(false);
  const viewport = useRef<SlicerViewportHandle>(null);

  const options = printers.kind === 'loaded' ? printers.options : [];
  const printer =
    options.find((option) => option.value === chosenPrinter) ?? options[0];
  const model = file.status === 'ready' ? file.model : undefined;
  const { shownFile } = pipeline;
  const printerControl =
    printers.kind === 'loaded' ? (
      <PrinterTypePicker
        options={options}
        value={printer?.value}
        onValueChange={setChosenPrinter}
        className="w-full"
      />
    ) : printers.kind === 'loading' ? (
      <span role="status" className="text-sm text-muted-foreground">
        Loading printers…
      </span>
    ) : (
      <span className="text-sm text-muted-foreground">
        The printers could not be loaded.
      </span>
    );

  return (
    <SlicerFeatureProvider supported={SUPPORTED_FEATURES}>
      <FileDropTarget
        className="h-full"
        message="Drop to open the file"
        onFiles={([first]) => {
          if (first) pipeline.openFile(first);
        }}
      >
        <SlicerShell
          mainLandmark={false}
          left={
            stage === 'model' ? (
              <ModelSettings printer={printerControl} />
            ) : print ? (
              <PrintSummary
                toolpaths={print.toolpaths}
                summary={print.summary}
                view={layers}
              />
            ) : undefined
          }
          leftCollapsed={stage === 'review'}
          rightExpanded={stage === 'review'}
          right={
            <SubmissionPanel
              title={routePaths.slicer.label}
              stage={stage}
              printerName={printer?.name}
              summary={print?.summary}
              step={pipeline.step}
              onNext={pipeline.next}
              onBack={pipeline.canGoBack ? pipeline.back : undefined}
            />
          }
          header={
            <>
              {/* Equal-width sides keep the stage steps in the true centre. */}
              <span className="min-w-0 flex-1 basis-0" />
              <StageIndicator
                stage={stage}
                unavailable={pipeline.unavailableStages}
                onStageChange={pipeline.goTo}
                className="shrink-0"
              />
              <span className="flex min-w-0 flex-1 basis-0 items-center justify-end gap-3">
                {shownFile && (
                  <>
                    <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
                      <FileIcon className="size-4 shrink-0" />
                      <span
                        className="truncate font-semibold"
                        title={shownFile.name}
                      >
                        {shownFile.name}
                      </span>
                    </span>
                    <OpenFileButton
                      label="Open file"
                      variant="secondary"
                      onFile={pipeline.openFile}
                    />
                  </>
                )}
              </span>
            </>
          }
        >
          <SlicerViewport
            ref={viewport}
            label={slicerViewportLabel(
              view,
              file.status === 'ready' ? file.file : undefined,
              gcode.status === 'ready' ? gcode.file : undefined,
            )}
            buildVolume={printer?.buildVolume}
            model={model}
            buildVolumeVisible={buildVolumeVisible}
            crossSection={crossSection}
            view={view}
            toolpaths={print?.toolpaths}
            layerWindow={layers.window}
            hiddenLines={layers.hidden}
            seamsVisible={layers.seamsVisible}
            edgesVisible={edgesVisible}
            ghostVisible={ghostVisible}
            colourBy={layers.colourBy}
            onKeyDown={
              view === 'layers'
                ? (event) => layers.onArrowKey(event)
                : undefined
            }
          >
            {printers.kind === 'failed' && (
              <PrinterTypesAlert failure={printers.failure} onRetry={retry} />
            )}
            {view === 'model' && (
              <ModelStatus
                state={file}
                onFile={pipeline.openFile}
                gcodeName={
                  gcode.status === 'empty' ? undefined : gcode.file.name
                }
              />
            )}
            {view === 'layers' && (
              <GcodeStatus
                state={gcode}
                onFile={pipeline.openFile}
                modelName={file.status === 'ready' ? file.file.name : undefined}
              />
            )}
            <div className="absolute top-4 left-4">
              <ViewOptions
                options={
                  view === 'model'
                    ? [
                        {
                          label: 'Model edges',
                          checked: edgesVisible,
                          onCheckedChange: setEdgesVisible,
                        },
                      ]
                    : [
                        {
                          label: 'Layers above',
                          checked: ghostVisible,
                          onCheckedChange: setGhostVisible,
                        },
                      ]
                }
              />
            </div>
            <div className="absolute bottom-4 left-4">
              <ViewToolbar
                onFit={() => viewport.current?.fit()}
                buildVolumeVisible={buildVolumeVisible}
                onBuildVolumeVisibleChange={setBuildVolumeVisible}
                crossSection={crossSection}
                onCrossSectionChange={setCrossSection}
                hasModel={view === 'model' && model !== undefined}
              />
            </div>
            {view === 'model' && model && (
              <div className="absolute right-4 bottom-4">
                <ModelInfo model={model} />
              </div>
            )}
            {view === 'layers' && print && (
              <>
                <LayerSlider
                  toolpaths={print.toolpaths}
                  view={layers}
                  className="absolute top-6 right-4 bottom-24"
                />
                <MoveSlider
                  toolpaths={print.toolpaths}
                  view={layers}
                  className="absolute right-20 bottom-4 left-48"
                />
              </>
            )}
          </SlicerViewport>
        </SlicerShell>
      </FileDropTarget>
    </SlicerFeatureProvider>
  );
}
