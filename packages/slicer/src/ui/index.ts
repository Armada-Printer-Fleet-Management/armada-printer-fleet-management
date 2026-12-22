// The slicer's shared UI: React and three.js, kept out of the main entry so the job worker never
// bundles either.
export { loadModel, type LoadedModel } from './model/load-model';
export { ModelStatus, type ModelStatusProps } from './model/ModelStatus';
export {
  OpenModelButton,
  type OpenModelButtonProps,
} from './model/OpenModelButton';
export {
  MODEL_FILE_ACCEPT,
  modelFileProblem,
  useModelFile,
  type ModelFileState,
} from './model/use-model-file';
export {
  formatBuildVolume,
  PrinterTypePicker,
  type PrinterTypeOption,
  type PrinterTypePickerProps,
} from './shell/PrinterTypePicker';
export {
  slicerButtonClass,
  type SlicerButtonVariant,
} from './shell/button-class';
export {
  PrinterTypesAlert,
  type PrinterTypesAlertProps,
} from './shell/PrinterTypesAlert';
export { SlicerShell, type SlicerShellProps } from './shell/SlicerShell';
export {
  printerTypeOption,
  usePrinterTypes,
  type PrinterTypeSource,
  type PrinterTypesState,
} from './shell/use-printer-types';
export { GcodeStatus, type GcodeStatusProps } from './layers/GcodeStatus';
export { PrintSummary, type PrintSummaryProps } from './layers/PrintSummary';
export {
  LayerSlider,
  MoveSlider,
  type LayerSliderProps,
  type MoveSliderProps,
} from './layers/LayerSliders';
export type { ColourBy } from './layers/line-types';
export {
  GCODE_FILE_ACCEPT,
  gcodeFileProblem,
  useGcodeFile,
  type GcodeFileState,
} from './layers/use-gcode-file';
export {
  useLayerView,
  type ArrowOwner,
  type LayerViewOptions,
  type LayerViewState,
} from './layers/use-layer-view';
export {
  OpenFileButton,
  SLICER_FILE_ACCEPT,
  type OpenFileButtonProps,
} from './shell/OpenFileButton';
export { ModelInfo } from './viewport/ModelInfo';
export type { BuildVolume, SlicerView } from './viewport/scene';
export type { LayerWindow } from './viewport/toolpath-layer';
export {
  slicerViewportLabel,
  SlicerViewport,
  type SlicerViewportHandle,
  type SlicerViewportProps,
} from './viewport/SlicerViewport';
export { ViewToolbar, type ViewToolbarProps } from './viewport/ViewToolbar';
export {
  ViewOptions,
  type ViewOption,
  type ViewOptionsProps,
} from './viewport/ViewOptions';
