import { cn } from '@armada/ui-kit';
import * as React from 'react';

import type { LoadedModel } from '../model/load-model';
import { type BuildVolume, SlicerScene } from './scene';
import { onThemeChange } from './theme-colours';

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
  className?: string;
  /** Laid over the view: its toolbars, readouts and messages. */
  children?: React.ReactNode;
  ref?: React.Ref<SlicerViewportHandle>;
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
            className="absolute inset-0 block size-full touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          />
          <p id={hintId} className="sr-only">
            Drag to rotate, right-drag to pan and scroll to zoom towards the
            pointer. With the view focused, the arrow keys pan and Shift with an
            arrow key rotates.
          </p>
          {children}
        </>
      )}
    </div>
  );
}
