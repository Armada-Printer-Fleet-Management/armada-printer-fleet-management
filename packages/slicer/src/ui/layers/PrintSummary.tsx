import {
  cn,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  formatDuration,
  InfoIcon,
  SegmentedControl,
  StatTile,
  Tooltip,
} from '@armada/ui-kit';

import type { SliceSummary } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import { LayerDetails } from './LayerDetails';
import {
  durationSeconds,
  extruderRows,
  filamentGrams,
  formatGrams,
  formatMetres,
  lineTypeRows,
} from './layer-stats';
import { type ColourBy, extruderColour } from './line-types';
import type { LayerViewState } from './use-layer-view';

const PERCENT = 100;
const percent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const FILAMENT_ASSUMPTION = 'Grams assume PLA on 1.75 mm filament';

const COLOUR_BY_OPTIONS = [
  { value: 'line-type', label: 'Line type' },
  { value: 'extruder', label: 'Extruder' },
] as const satisfies readonly { value: ColourBy; label: string }[];

const ROW_GRID = 'grid grid-cols-[1rem_1fr_2.75rem_2.5rem] items-center gap-2';
const ROW_BUTTON =
  'min-h-10 w-full cursor-pointer rounded-md px-2 text-sm hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring';
const HIDDEN_SWATCH = 'border border-muted-foreground bg-transparent';

export interface PrintSummaryProps {
  toolpaths: Toolpaths;
  summary: SliceSummary;
  view: LayerViewState;
}

/**
 * The layer view's panel, about this print: its time and filament, what the lines are coloured by,
 * each extruder's filament, the line types (selecting one hides or shows it) and the shown layer.
 */
export function PrintSummary({ toolpaths, summary, view }: PrintSummaryProps) {
  const { colourBy, setColourBy } = view;
  const extruders = extruderRows(summary);
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">Print summary</h2>
        <Tooltip label={FILAMENT_ASSUMPTION} side="left">
          <button
            type="button"
            aria-label={FILAMENT_ASSUMPTION}
            className="cursor-help rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          >
            <InfoIcon className="size-4" />
          </button>
        </Tooltip>
      </div>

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

      <div className="flex items-center justify-between gap-3">
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          Colour by
        </span>
        <SegmentedControl
          label="Colour by"
          name="layer-colour-by"
          className="shrink-0"
          options={COLOUR_BY_OPTIONS}
          value={colourBy}
          onValueChange={setColourBy}
        />
      </div>

      {extruders.length > 0 && (
        <ul className="grid gap-1" aria-label="Extruders">
          {extruders.map(({ extruder, grams }) => (
            <li
              key={extruder}
              className="flex min-h-10 items-center gap-3 rounded-md bg-secondary px-3 text-sm text-foreground"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-4 rounded-full',
                  extruderColour(extruder).swatchClass,
                )}
              />
              <span className="flex-1">T{extruder}</span>
              <span className="font-mono">{formatGrams(grams)} g</span>
            </li>
          ))}
        </ul>
      )}

      <Collapsible>
        <CollapsibleTrigger>Line types</CollapsibleTrigger>
        <CollapsibleContent className="px-1">
          <LineTypeList summary={summary} view={view} />
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open>
        <CollapsibleTrigger>
          Layer {view.top + 1} of {view.layerCount}
        </CollapsibleTrigger>
        <CollapsibleContent>
          <LayerDetails toolpaths={toolpaths} top={view.top} />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

/** One row per line type, plus seams; selecting a row hides or shows it. */
function LineTypeList({
  summary,
  view,
}: {
  summary: SliceSummary;
  view: LayerViewState;
}) {
  const { hidden, toggleLine, seamsVisible, toggleSeams } = view;
  const rows = lineTypeRows(summary);
  return (
    <div className="grid gap-1">
      <div
        aria-hidden="true"
        className={cn(ROW_GRID, 'px-2 font-mono text-xs text-muted-foreground')}
      >
        <span />
        <span>Line type</span>
        <span className="text-right">Time</span>
        <span className="text-right">g</span>
      </div>
      <ul className="grid gap-0.5" aria-label="Line types">
        {rows.map(({ lineType, timeShare, grams, present }) => {
          const shown = present && !hidden.has(lineType.feature);
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  'size-4 rounded-sm',
                  shown ? lineType.swatchClass : HIDDEN_SWATCH,
                )}
              />
              <span className="text-left">{lineType.label}</span>
              <span className="text-right font-mono">
                {present ? `${percent.format(timeShare * PERCENT)} %` : '–'}
              </span>
              <span className="text-right font-mono">
                {grams === undefined ? '–' : formatGrams(grams)}
              </span>
            </>
          );
          return (
            <li key={lineType.feature}>
              {present ? (
                <button
                  type="button"
                  aria-pressed={shown}
                  title={
                    shown ? `Hide ${lineType.label}` : `Show ${lineType.label}`
                  }
                  onClick={() => toggleLine(lineType.feature)}
                  className={cn(
                    ROW_GRID,
                    ROW_BUTTON,
                    shown ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {content}
                </button>
              ) : (
                <div
                  className={cn(
                    ROW_GRID,
                    'min-h-10 px-2 text-sm text-muted-foreground',
                  )}
                >
                  {content}
                  <span className="sr-only">, not in this print</span>
                </div>
              )}
            </li>
          );
        })}
        <li>
          <button
            type="button"
            aria-pressed={seamsVisible}
            title={seamsVisible ? 'Hide seams' : 'Show seams'}
            onClick={toggleSeams}
            className={cn(
              ROW_GRID,
              ROW_BUTTON,
              seamsVisible ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-4 rounded-full',
                seamsVisible ? 'bg-line-seam' : HIDDEN_SWATCH,
              )}
            />
            <span className="text-left">Seams</span>
            <span className="text-right font-mono">–</span>
            <span className="text-right font-mono">–</span>
          </button>
        </li>
      </ul>
      <p className="px-2 text-sm text-muted-foreground">
        Select a row to hide or show it. Travel, support and seams start hidden.
      </p>
    </div>
  );
}
