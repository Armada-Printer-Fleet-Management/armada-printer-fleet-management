import {
  ChevronLeftIcon,
  ChevronRightIcon,
  cn,
  formatDuration,
  StatTile,
} from '@armada/ui-kit';
import type * as React from 'react';

import type { SliceSummary } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import {
  durationSeconds,
  filamentGrams,
  formatGrams,
  formatMetres,
} from '../layers/layer-stats';
import { slicerButtonClass } from './button-class';
import type { PipelineStep, SlicerStage } from './pipeline';
import { UNAVAILABLE_CLASS, UnavailableReason } from './UnavailableReason';

const UNAVAILABLE_FILL =
  'aria-disabled:border-transparent aria-disabled:bg-secondary aria-disabled:hover:bg-secondary';

export interface SubmissionPanelProps {
  /** The print job's name, the page's main heading. */
  title: React.ReactNode;
  stage: SlicerStage;
  /** The chosen printer's name, once one is chosen. */
  printerName?: string;
  /** The print's summary, once there is a print. */
  summary?: SliceSummary;
  /** The step the progression button runs. */
  step: PipelineStep;
  onNext: () => void;
  /** Returns to the previous stage; unset at the first. */
  onBack?: () => void;
}

/**
 * The slicer's right panel, about the print job and the account rather than one stage's details.
 * It grows as the print moves on: the printer in Model, a note on checks in Layers, and in Review,
 * where the page gives it half the width, the checks, the print, the filament ledger and the
 * submission. Its progression button, at the bottom, moves the print on.
 */
export function SubmissionPanel({
  title,
  stage,
  printerName,
  summary,
  step,
  onNext,
  onBack,
}: SubmissionPanelProps) {
  return (
    <div className="@container flex h-full flex-col gap-6 p-4">
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>

      {stage === 'review' ? (
        <div className="grid gap-6 @3xl:grid-cols-[3fr_2fr]">
          <ChecksSection />
          <div className="grid content-start gap-6">
            <PrintSection printerName={printerName} summary={summary} />
            <PanelSection title="Filament ledger">
              {/* BIG TODO: the account's filament balance and what this print takes from it,
                  once the filament allocation epic serves them. */}
              <Placeholder>
                Your filament balance and what this print uses from it.
              </Placeholder>
            </PanelSection>
            <PanelSection title="Submission">
              {/* BIG TODO: where the print goes and the confirmation before it is submitted. */}
              <Placeholder>Where the print is sent, to confirm.</Placeholder>
            </PanelSection>
          </div>
        </div>
      ) : (
        <div className="grid gap-6">
          <PanelSection title="Printer">
            <p className="text-sm text-foreground">
              {printerName ?? 'No printer chosen'}
            </p>
          </PanelSection>
          {stage === 'layers' && (
            <PanelSection title="Checks">
              <p className="text-sm text-muted-foreground">
                The print is checked for problems when you review it.
              </p>
            </PanelSection>
          )}
        </div>
      )}

      <div className="mt-auto flex gap-2 @3xl:ml-auto @3xl:w-96">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={slicerButtonClass('secondary', 'min-h-11')}
          >
            <ChevronLeftIcon className="size-4" />
            Back
          </button>
        )}
        <UnavailableReason
          reason={step.unavailable}
          side="top"
          className="flex flex-1"
        >
          {(unavailable) => (
            <button
              type="button"
              {...unavailable}
              onClick={step.unavailable ? undefined : onNext}
              className={slicerButtonClass(
                'primary',
                cn(
                  'min-h-11 w-full justify-center',
                  UNAVAILABLE_CLASS,
                  UNAVAILABLE_FILL,
                ),
              )}
            >
              {step.label}
              <ChevronRightIcon className="size-4" />
            </button>
          )}
        </UnavailableReason>
      </div>
    </div>
  );
}

function PanelSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid content-start gap-2">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/**
 * Where review lists what is wrong with the print. BIG TODO: once checks run, each problem is a
 * card here: what is wrong, the layers it is on, "Show on print" to move the layer view there, and
 * "Fix in Model" to go back and change the model. The count heads the section.
 */
function ChecksSection() {
  return (
    <PanelSection title="Checks">
      <div className="grid min-h-64 place-content-center gap-2 rounded-lg border border-dashed border-border p-6 text-center">
        <p className="text-sm font-medium text-foreground">
          No checks have run yet
        </p>
        <p className="text-sm text-muted-foreground">
          Problems with the print will be listed here, with where they are on
          the print and how to fix them in Model.
        </p>
      </div>
    </PanelSection>
  );
}

function PrintSection({
  printerName,
  summary,
}: {
  printerName: string | undefined;
  summary: SliceSummary | undefined;
}) {
  return (
    <PanelSection title="Print">
      {summary ? (
        <dl className="grid grid-cols-2 gap-2">
          <StatTile
            tone="accent"
            label="Print time"
            value={formatDuration(durationSeconds(summary.printTime))}
          />
          <StatTile
            tone="accent"
            label="Filament"
            value={
              <>
                {formatGrams(filamentGrams(summary.filamentLengthMm))} g
                <span className="block text-sm font-normal whitespace-nowrap">
                  {formatMetres(summary.filamentLengthMm)}
                </span>
              </>
            }
          />
        </dl>
      ) : (
        <Placeholder>Slice the model to see its print.</Placeholder>
      )}
      <p className="text-sm text-muted-foreground">
        On {printerName ?? 'no printer chosen'}
      </p>
    </PanelSection>
  );
}
