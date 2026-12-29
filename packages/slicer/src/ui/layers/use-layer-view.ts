import * as React from 'react';

import type { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import type { LayerWindow } from '../viewport/toolpath-layer';
import { layerMoves } from './layer-stats';
import { type ColourBy, INITIALLY_HIDDEN } from './line-types';

export interface LayerViewOptions {
  /** The layer to open at, counted from zero, such as the one a print failed on. The top by default. */
  initialLayer?: number;
}

/** Which arrow keys a focused control already answers itself, so they are left to it. */
export type ArrowOwner = 'layers' | 'moves';

const ARROW_STEPS = new Map<string, readonly [ArrowOwner, number]>([
  ['ArrowUp', ['layers', 1]],
  ['ArrowDown', ['layers', -1]],
  ['ArrowRight', ['moves', 1]],
  ['ArrowLeft', ['moves', -1]],
]);

interface Position {
  toolpaths: Toolpaths | undefined;
  bottom: number;
  top: number;
  move: number;
}

function opening(
  toolpaths: Toolpaths | undefined,
  initialLayer?: number,
): Position {
  const last = Math.max(0, (toolpaths?.layerStarts.length ?? 0) - 1);
  const top = Math.min(Math.max(initialLayer ?? last, 0), last);
  return {
    toolpaths,
    bottom: 0,
    top,
    move: toolpaths ? layerMoves(toolpaths, top) : 0,
  };
}

/**
 * The layer view's state: the layers and moves drawn, the line types hidden, whether seams show,
 * and what the lines are coloured by. A new print opens at `initialLayer` with every move of that layer drawn.
 */
export function useLayerView(
  toolpaths: Toolpaths | undefined,
  { initialLayer }: LayerViewOptions = {},
) {
  const [position, setPosition] = React.useState(() =>
    opening(toolpaths, initialLayer),
  );
  const [hidden, setHidden] =
    React.useState<ReadonlySet<ToolpathFeature>>(INITIALLY_HIDDEN);
  const [colourBy, setColourBy] = React.useState<ColourBy>('line-type');
  // Seams start hidden, like travel: they matter when checking a surface, not at first look.
  const [seamsVisible, setSeamsVisible] = React.useState(false);
  const toggleSeams = React.useCallback(
    () => setSeamsVisible((visible) => !visible),
    [],
  );

  // A new print starts again from its opening layer, during this render rather than after it.
  let current = position;
  if (position.toolpaths !== toolpaths) {
    current = opening(toolpaths, initialLayer);
    setPosition(current);
  }
  const { bottom, top, move } = current;
  const layerCount = toolpaths?.layerStarts.length ?? 0;
  const moves = toolpaths ? layerMoves(toolpaths, top) : 0;

  const setRange = React.useCallback((nextBottom: number, nextTop: number) => {
    setPosition((previous) => {
      if (!previous.toolpaths) return previous;
      const last = previous.toolpaths.layerStarts.length - 1;
      const clampedTop = Math.min(Math.max(nextTop, 0), last);
      const clampedBottom = Math.min(Math.max(nextBottom, 0), clampedTop);
      return {
        ...previous,
        bottom: clampedBottom,
        top: clampedTop,
        // A new top layer is shown whole; moving only the bottom keeps the move.
        move:
          clampedTop === previous.top
            ? previous.move
            : layerMoves(previous.toolpaths, clampedTop),
      };
    });
  }, []);

  const setMove = React.useCallback((next: number) => {
    setPosition((previous) => {
      if (!previous.toolpaths) return previous;
      const count = layerMoves(previous.toolpaths, previous.top);
      return {
        ...previous,
        move: Math.min(Math.max(next, 1), Math.max(count, 1)),
      };
    });
  }, []);

  const toggleLine = React.useCallback((feature: ToolpathFeature) => {
    setHidden((previous) => {
      const next = new Set(previous);
      if (!next.delete(feature)) next.add(feature);
      return next;
    });
  }, []);

  /** ↑ and ↓ step one layer, ← and → one move. Keys the focused control owns are left to it. */
  const onArrowKey = React.useCallback(
    (event: React.KeyboardEvent, owner?: ArrowOwner) => {
      const action = ARROW_STEPS.get(event.key);
      if (!action || event.altKey || event.ctrlKey || event.metaKey) return;
      const [axis, delta] = action;
      if (axis === owner) return;
      event.preventDefault();
      if (axis === 'layers') setRange(bottom, top + delta);
      else setMove(move + delta);
    },
    [bottom, top, move, setRange, setMove],
  );

  const window = React.useMemo<LayerWindow>(
    () => ({ bottomLayer: bottom, topLayer: top, move }),
    [bottom, top, move],
  );

  return {
    layerCount,
    bottom,
    top,
    move,
    moves,
    window,
    setRange,
    setMove,
    hidden,
    toggleLine,
    seamsVisible,
    toggleSeams,
    colourBy,
    setColourBy,
    onArrowKey,
  };
}

export type LayerViewState = ReturnType<typeof useLayerView>;
