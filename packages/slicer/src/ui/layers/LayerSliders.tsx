import { cn, RangeSlider, Slider, Tooltip } from '@armada/ui-kit';

import type { Toolpaths } from '../../slicing/types';
import { moveFeature } from './layer-stats';
import { lineType } from './line-types';
import type { LayerViewState } from './use-layer-view';

const PERCENT = 100;
// Shown on hover and keyboard focus. The same keys work with the 3D view focused.
const LAYER_KEYS_HINT = '↑ ↓ step layers';
const MOVE_KEYS_HINT = '← → step moves';
// Half the slider's thumb: the thumb's centre runs this far inside each end of the track.
const THUMB_HALF_PX = 12;
const count = new Intl.NumberFormat();
const millimetres = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export interface LayerSliderProps {
  toolpaths: Toolpaths;
  view: LayerViewState;
  className?: string;
}

/**
 * The vertical layer slider: the top handle is the layer shown, the bottom handle the lowest layer
 * drawn. A readout beside the top handle gives its layer and height.
 */
export function LayerSlider({ toolpaths, view, className }: LayerSliderProps) {
  const { layerCount, bottom, top, setRange, onArrowKey } = view;
  const z = toolpaths.layerZ[top] ?? 0;
  // The readout follows the top handle's centre, which runs between the track's inset ends.
  const fromTop = layerCount > 1 ? 1 - top / (layerCount - 1) : 0;
  return (
    <div className={cn('relative flex justify-end', className)}>
      <p
        aria-hidden="true"
        className="pointer-events-none absolute right-12 -translate-y-1/2 rounded-md border border-border bg-card px-2 py-1 font-mono text-xs whitespace-nowrap text-foreground shadow-sm"
        style={{
          top: `calc(${THUMB_HALF_PX}px + ${fromTop * PERCENT}% - ${fromTop * 2 * THUMB_HALF_PX}px)`,
        }}
      >
        <span className="font-semibold">{count.format(top + 1)}</span>{' '}
        <span className="text-muted-foreground">
          Z {millimetres.format(z)} mm
        </span>
      </p>
      <Tooltip label={LAYER_KEYS_HINT} side="left" className="h-full">
        <RangeSlider
          orientation="vertical"
          lowLabel="Lowest layer shown"
          highLabel="Layer"
          min={1}
          max={Math.max(layerCount, 1)}
          value={[bottom + 1, top + 1]}
          onValueChange={([low, high]) => setRange(low - 1, high - 1)}
          valueText={(layer) =>
            `Layer ${count.format(layer)} of ${count.format(layerCount)}, height ${millimetres.format(toolpaths.layerZ[layer - 1] ?? 0)} millimetres`
          }
          onKeyDown={(event) => onArrowKey(event, 'layers')}
          disabled={layerCount < 2}
        />
      </Tooltip>
    </div>
  );
}

export interface MoveSliderProps {
  toolpaths: Toolpaths;
  view: LayerViewState;
  className?: string;
}

/** The horizontal move slider: how many of the shown layer's moves are drawn, and the last one's type. */
export function MoveSlider({ toolpaths, view, className }: MoveSliderProps) {
  const { top, move, moves, setMove, onArrowKey } = view;
  const feature = moveFeature(toolpaths, top, move - 1);
  const typeName = lineType(feature)?.label.toLowerCase() ?? 'move';
  return (
    <div className={cn('grid gap-1', className)}>
      <p className="font-mono text-xs text-foreground">
        Move {count.format(move)} of {count.format(moves)} · {typeName}
      </p>
      <Tooltip label={MOVE_KEYS_HINT} side="top" className="flex">
        <Slider
          label="Move"
          min={1}
          max={Math.max(moves, 1)}
          value={move}
          onValueChange={setMove}
          valueText={(value) =>
            `Move ${count.format(value)} of ${count.format(moves)}`
          }
          onKeyDown={(event) => onArrowKey(event, 'moves')}
          disabled={moves < 2}
        />
      </Tooltip>
    </div>
  );
}
