import * as React from 'react';

import { useGcodeFile } from '../layers/use-gcode-file';
import { useModelFile } from '../model/use-model-file';
import {
  isGcodeFile,
  nextStep,
  previousStage,
  type SlicerStage,
  STAGE_VIEW,
  stageUnavailable,
} from './pipeline';

/**
 * The slicer page's state: the one open file (a model or G-code), the stage it is at, and the
 * step that moves it on. Opening G-code goes to Layers; opening a model goes to Model.
 */
export function useSlicerPipeline() {
  const model = useModelFile();
  const gcode = useGcodeFile();
  const [stage, setStage] = React.useState<SlicerStage>('model');

  const print = gcode.state.status === 'ready' ? gcode.state.result : undefined;
  const hasModel = model.state.status === 'ready';
  // BIG TODO: once slicing runs here, a print is current only while the model is unchanged since
  // it was sliced. Today every print is imported G-code, which closes the model.
  const printIsCurrent = print !== undefined;
  const opening =
    model.state.status === 'loading' || gcode.state.status === 'loading';
  const state = { stage, hasModel, printIsCurrent, opening };
  const step = nextStep(state);
  const unavailableStages = stageUnavailable(state);

  const goTo = (target: SlicerStage) => {
    if (!unavailableStages[target]) setStage(target);
  };

  const openFile = (file: File) => {
    if (isGcodeFile(file)) {
      model.clear();
      gcode.open(file);
      setStage('layers');
    } else {
      gcode.clear();
      model.open(file);
      setStage('model');
    }
  };

  const next = () => {
    if (step.unavailable) return;
    if (step.action === 'slice' || step.action === 'layers') setStage('layers');
    else if (step.action === 'review') setStage('review');
  };

  const back = () => {
    const previous = previousStage(stage);
    if (previous) setStage(previous);
  };

  // The header names the one open file, a model or G-code, at every stage.
  const shownFile =
    gcode.state.status !== 'empty'
      ? gcode.state.file
      : model.state.status !== 'empty'
        ? model.state.file
        : undefined;

  return {
    model: model.state,
    gcode: gcode.state,
    print,
    stage,
    view: STAGE_VIEW[stage],
    step,
    unavailableStages,
    canGoBack: previousStage(stage) !== undefined,
    shownFile,
    openFile,
    next,
    back,
    goTo,
  };
}

export type SlicerPipeline = ReturnType<typeof useSlicerPipeline>;
