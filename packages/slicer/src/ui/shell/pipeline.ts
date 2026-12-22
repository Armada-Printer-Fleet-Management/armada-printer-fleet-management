/**
 * The slicer page's pipeline: the stage a print is at, and the one step that moves it on.
 *
 *   Model ──Slice──▶ Layers ──Review──▶ Review ──Submit──▶ submitted
 *     ▲                │                  │
 *     └─────Back───────┘◀──────Back───────┘
 *
 * A print that no longer matches its model (or has no print yet) turns Review and Submit back
 * into Slice, so a stale print can never move forward. The stage steps also jump to any stage
 * that has something to show.
 */
// BIG TODO: these stages, labels and steps are the student's submission flow, used by both apps.
// Staff on the desktop need their own (reviewing a submitted print rather than submitting one),
// chosen from the enabled SlicerFeatures rather than per page.
import type { SlicerView } from '../viewport/scene';

export type SlicerStage = 'model' | 'layers' | 'review';

export const SLICER_STAGES: readonly SlicerStage[] = [
  'model',
  'layers',
  'review',
];

/** The 3D view each stage shows; Review shows the print's layers, read-only. */
export const STAGE_VIEW: Record<SlicerStage, SlicerView> = {
  model: 'model',
  layers: 'layers',
  review: 'layers',
};

export type PipelineAction = 'slice' | 'layers' | 'review' | 'submit';

export interface PipelineStep {
  action: PipelineAction;
  label: string;
  /** Why the step cannot run now, in words a person can act on; unset when it can. */
  unavailable?: string;
}

export interface PipelineState {
  stage: SlicerStage;
  hasModel: boolean;
  /** Whether there is a print that matches the open model, or imported G-code with no model. */
  printIsCurrent: boolean;
  /** Whether a model or G-code file is still being read. */
  opening: boolean;
}

// BIG TODO: slicing and submitting are placeholders until slicing with the default profile and
// confirming a submission are built. Until then Slice from Model only moves on to Layers, and
// these explain why the step cannot run.
const SLICING_UNAVAILABLE = 'Slicing here is not available yet';
const SUBMITTING_UNAVAILABLE = 'Submitting is not available yet';
const NO_MODEL = 'Open a model to slice it';
const OPENING = 'Wait for the file to open';

/** The step the progression button runs from this state. */
export function nextStep({
  stage,
  hasModel,
  printIsCurrent,
  opening,
}: PipelineState): PipelineStep {
  if (opening) {
    return stage === 'model'
      ? { action: 'slice', label: 'Slice', unavailable: OPENING }
      : { action: 'review', label: 'Review', unavailable: OPENING };
  }
  if (stage === 'model') {
    if (hasModel) return { action: 'slice', label: 'Slice' };
    if (printIsCurrent) return { action: 'layers', label: 'View layers' };
    return { action: 'slice', label: 'Slice', unavailable: NO_MODEL };
  }
  if (!printIsCurrent) {
    return {
      action: 'slice',
      label: 'Slice',
      unavailable: hasModel ? SLICING_UNAVAILABLE : NO_MODEL,
    };
  }
  if (stage === 'layers') return { action: 'review', label: 'Review' };
  return {
    action: 'submit',
    label: 'Submit',
    unavailable: SUBMITTING_UNAVAILABLE,
  };
}

const NOTHING_TO_SHOW = 'Open a model or G-code first';
const NOTHING_TO_REVIEW = 'Slice the model to review its print';

/**
 * Why each stage cannot be opened from the stage steps now, or nothing when it can. Model always
 * can; Layers needs a file; Review needs a print that matches the model.
 */
export function stageUnavailable({
  hasModel,
  printIsCurrent,
  opening,
}: PipelineState): Record<SlicerStage, string | undefined> {
  return {
    model: undefined,
    layers: hasModel || printIsCurrent || opening ? undefined : NOTHING_TO_SHOW,
    review: printIsCurrent ? undefined : NOTHING_TO_REVIEW,
  };
}

/** The stage Back returns to, or nothing at the first stage. */
export function previousStage(stage: SlicerStage): SlicerStage | undefined {
  const index = SLICER_STAGES.indexOf(stage);
  return index > 0 ? SLICER_STAGES[index - 1] : undefined;
}

const GCODE_EXTENSION = /\.gcode$/i;

/** Whether a chosen or dropped file is G-code, which opens in Layers rather than Model. */
export function isGcodeFile(file: File): boolean {
  return GCODE_EXTENSION.test(file.name);
}
