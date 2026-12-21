import { requestFailure } from '@armada/api-client';
import { OrganizationInfoSchema } from '@armada/api-client/gen/organization/v1/organization_info_pb';
import { read } from '@armada/organization-info';
import { SlicerFeature, SlicerFeatureProvider } from '@armada/slicer/react';
import {
  ModelInfo,
  ModelStatus,
  OpenModelButton,
  PrinterTypePicker,
  PrinterTypesAlert,
  SlicerShell,
  slicerButtonClass,
  SlicerViewport,
  ViewToolbar,
  type SlicerViewportHandle,
  useModelFile,
  usePrinterTypes,
} from '@armada/slicer/ui';
import {
  ChevronLeftIcon,
  FileDropTarget,
  FileIcon,
  OrganizationLogo,
} from '@armada/ui-kit';
import { useRef, useState } from 'react';
import { Link } from 'react-router';

import { apiClient } from '../lib/api';
import { routePaths } from '../routes';

// Students prepare and check their own prints here; staff review happens in the desktop app.
const SUPPORTED_FEATURES = [
  SlicerFeature.EDUCATION,
  SlicerFeature.PRE_SUBMISSION_REVIEW,
] as const;

// The organization title reads "<name> - <tagline>"; the header shows the name only.
const organizationName = read(OrganizationInfoSchema).title.split(' - ')[0];

const listPrinterTypes = () => apiClient.printers.listPrinterTypes();

/** Where a student opens a model and sees it on the printer's bed before preparing it. */
export function SlicerPage() {
  const { state: file, open } = useModelFile();
  const { state: printers, retry } = usePrinterTypes(
    listPrinterTypes,
    requestFailure,
  );
  const [chosenPrinter, setChosenPrinter] = useState<string>();
  const [buildVolumeVisible, setBuildVolumeVisible] = useState(true);
  const [crossSection, setCrossSection] = useState<number>();
  const viewport = useRef<SlicerViewportHandle>(null);

  const options = printers.kind === 'loaded' ? printers.options : [];
  const printer =
    options.find((option) => option.value === chosenPrinter) ?? options[0];
  const model = file.status === 'ready' ? file.model : undefined;
  const hasFile = file.status !== 'empty';

  return (
    <SlicerFeatureProvider supported={SUPPORTED_FEATURES}>
      <FileDropTarget
        className="h-screen"
        message="Drop to open the model"
        onFiles={([first]) => {
          if (first) open(first);
        }}
      >
        <SlicerShell
          header={
            <>
              <Link
                to={routePaths.myPrints.path}
                className={slicerButtonClass()}
              >
                <ChevronLeftIcon className="size-4" />
                {routePaths.myPrints.label}
              </Link>
              <span className="flex shrink-0 items-center gap-2 border-r border-border pr-3">
                <OrganizationLogo className="size-8" />
                {/* The logo alone names the organization where the header is short of room. */}
                <span className="hidden font-semibold text-foreground lg:inline">
                  {organizationName}
                </span>
              </span>
              <h1 className="shrink-0 text-xl font-semibold text-foreground">
                {routePaths.slicer.label}
              </h1>
              {hasFile && (
                <span className="inline-flex h-10 min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                  <FileIcon className="size-4 shrink-0" />
                  <span className="truncate font-medium" title={file.file.name}>
                    {file.file.name}
                  </span>
                </span>
              )}
              {hasFile && (
                <OpenModelButton
                  label="Replace model"
                  variant="secondary"
                  onFile={open}
                  className="shrink-0"
                />
              )}
              <span className="hidden min-w-0 truncate text-sm text-muted-foreground xl:inline">
                {hasFile
                  ? 'or drop an STL or OBJ anywhere'
                  : 'Drop an STL or OBJ anywhere to open it'}
              </span>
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
