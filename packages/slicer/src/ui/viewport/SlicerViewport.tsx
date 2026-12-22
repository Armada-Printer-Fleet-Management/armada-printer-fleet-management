import { cn } from '@armada/ui-kit';
import * as React from 'react';

import type { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import type { ColourBy } from '../layers/line-types';
import type { LoadedModel } from '../model/load-model';
import { type BuildVolume, SlicerScene, type SlicerView } from './scene';
import { onThemeChange } from './theme-colours';
import type { LayerWindow } from './toolpath-layer';

const NO_HIDDEN_LINES: ReadonlySet<ToolpathFeature> = new Set();

/** What a page can ask of the 3D view. */
export interface SlicerViewportHandle {
  /** Frames the bed and model from the default view. */
  fit(): void;
}

export interface SlicerViewportProps {
  /** The 3D view's accessible name, such as "3D view of bracket.stl". */
  label: string;
  buildVolume?: BuildVolume;
  model?: LoadedModel;
  buildVolumeVisible?: boolean;
  /** Share of the model's height to cut at, 0 to 1; unset shows all of it. */
  crossSection?: number;
  /** The model, or the toolpaths layer by layer. */
  view?: SlicerView;
  toolpaths?: Toolpaths;
  /** Which layers and moves the layer view draws. */
  layerWindow?: LayerWindow;
  hiddenLines?: ReadonlySet<ToolpathFeature>;
  /** Whether the layer view marks where each outer-wall loop starts. */
  seamsVisible?: boolean;
  /** Whether the layer view outlines the layers above the current one. */
  ghostVisible?: boolean;
  /** Whether the model view draws lines along the model's sharp edges. */
  edgesVisible?: boolean;
  colourBy?: ColourBy;
  /** Keys pressed while the 3D view has focus, such as the layer view's arrow keys. */
  onKeyDown?: React.KeyboardEventHandler<HTMLCanvasElement>;
  className?: string;
  /** Laid over the view: its toolbars, readouts and messages. */
  children?: React.ReactNode;
  ref?: React.Ref<SlicerViewportHandle>;
}

/** The 3D view's accessible name for what it shows: the open model, or the imported G-code. */
export function slicerViewportLabel(
  view: SlicerView,
  model: File | undefined,
  gcode: File | undefined,
): string {
  if (view === 'layers') {
    return gcode ? `Layer view of ${gcode.name}` : 'Layer view';
  }
  return model ? `3D view of ${model.name}` : '3D view of the bed';
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Whether the browser can draw WebGL 2, which three.js needs. Its test context is let go at once. */
function canDrawWebGL() {
  const context = document.createElement('canvas').getContext('webgl2');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

/** The model on the printer's bed, inside its build volume. Orbit, pan and zoom to inspect it. */
export function SlicerViewport({
  label,
  buildVolume,
  model,
  buildVolumeVisible = true,
  crossSection,
  view = 'model',
  toolpaths,
  layerWindow,
  hiddenLines = NO_HIDDEN_LINES,
  seamsVisible = false,
  ghostVisible = false,
  edgesVisible = true,
  colourBy = 'line-type',
  onKeyDown,
  className,
  children,
  ref,
}: SlicerViewportProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const sceneRef = React.useRef<SlicerScene | null>(null);
  const [unsupported] = React.useState(() => !canDrawWebGL());
  const hintId = React.useId();

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let scene: SlicerScene;
    try {
      scene = new SlicerScene(canvas, prefersReducedMotion);
    } catch {
      // canDrawWebGL() said yes but the context still failed, such as when the GPU is lost; the
      // view stays empty and the page around it keeps working.
      return;
    }
    sceneRef.current = scene;
    const resize = new ResizeObserver(([entry]) => {
      if (entry)
        scene.resize(entry.contentRect.width, entry.contentRect.height);
    });
    resize.observe(canvas);
    const stopWatchingTheme = onThemeChange(() => scene.refreshColours());
    return () => {
      stopWatchingTheme();
      resize.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    sceneRef.current?.setBuildVolume(buildVolume);
  }, [buildVolume]);

  React.useEffect(() => {
    sceneRef.current?.setModel(model);
  }, [model]);

  React.useEffect(() => {
    sceneRef.current?.setCrossSection(crossSection);
  }, [crossSection]);

  React.useEffect(() => {
    sceneRef.current?.setBuildVolumeVisible(buildVolumeVisible);
  }, [buildVolumeVisible]);

  React.useEffect(() => {
    sceneRef.current?.setView(view);
  }, [view]);

  React.useEffect(() => {
    sceneRef.current?.setToolpaths(toolpaths);
  }, [toolpaths]);

  React.useEffect(() => {
    if (layerWindow) sceneRef.current?.setLayerWindow(layerWindow);
  }, [layerWindow]);

  React.useEffect(() => {
    sceneRef.current?.setHiddenLines(hiddenLines);
  }, [hiddenLines]);

  React.useEffect(() => {
    sceneRef.current?.setSeamsVisible(seamsVisible);
  }, [seamsVisible]);

  React.useEffect(() => {
    sceneRef.current?.setGhostVisible(ghostVisible);
  }, [ghostVisible]);

  React.useEffect(() => {
    sceneRef.current?.setEdgesVisible(edgesVisible);
  }, [edgesVisible]);

  React.useEffect(() => {
    sceneRef.current?.setColourBy(colourBy);
  }, [colourBy]);

  React.useImperativeHandle(ref, () => ({
    fit: () => sceneRef.current?.fit(),
  }));

  return (
    <div
      className={cn(
        'relative size-full min-h-0 overflow-hidden bg-viewport-background',
        className,
      )}
    >
      {unsupported ? (
        <div
          role="alert"
          className="flex size-full items-center justify-center p-8"
        >
          <p className="max-w-sm text-center text-foreground">
            This device cannot draw the 3D view. Turn on hardware acceleration
            in your browser settings, or open the page on another computer.
          </p>
        </div>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            tabIndex={0}
            aria-label={label}
            aria-describedby={hintId}
            onKeyDown={onKeyDown}
            className="absolute inset-0 block size-full touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
          <p id={hintId} className="sr-only">
            {view === 'layers'
              ? 'Drag to rotate, right-drag to pan and scroll to zoom towards the pointer. With the view focused, the up and down arrow keys step one layer and the left and right arrow keys step one move.'
              : 'Drag to rotate, right-drag to pan and scroll to zoom towards the pointer. With the view focused, the arrow keys pan and Shift with an arrow key rotates.'}
          </p>
          {children}
        </>
      )}
    </div>
  );
}
