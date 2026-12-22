import { formatDuration, StatTile } from '@armada/ui-kit';

import type { Toolpaths } from '../../slicing/types';
import { layerDetails } from './layer-stats';

const count = new Intl.NumberFormat();
const millimetres = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export interface LayerDetailsProps {
  toolpaths: Toolpaths;
  /** The layer shown, counted from zero. */
  top: number;
}

/** The shown layer's height, time, moves and extruders. */
export function LayerDetails({ toolpaths, top }: LayerDetailsProps) {
  const layer = layerDetails(toolpaths, top);
  return (
    <dl className="grid grid-cols-2 gap-2">
      <StatTile label="Height" value={`${millimetres.format(layer.zMm)} mm`} />
      <StatTile label="Layer time" value={formatDuration(layer.seconds)} />
      <StatTile label="Moves" value={count.format(layer.moves)} />
      <StatTile
        label={layer.extruders.length > 1 ? 'Extruders' : 'Extruder'}
        value={
          layer.extruders.length > 0
            ? layer.extruders.map((extruder) => `T${extruder}`).join(', ')
            : '–'
        }
      />
    </dl>
  );
}
