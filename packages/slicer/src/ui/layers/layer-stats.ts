/**
 * What the layer view's panels show, worked out from a print's summary and toolpaths. Pure, so it
 * is tested without drawing anything. Layers and moves are counted from zero here; the panels add
 * one when they show them.
 */
import type { Duration } from '@bufbuild/protobuf/wkt';

import {
  type SliceSummary,
  ToolpathFeature,
} from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import { LINE_TYPES, type LineType } from './line-types';

// BIG TODO: grams assume PLA on 1.75 mm filament for every print, until the filament allocation
// epic gives each extruder its real material. Swap these for that material's values.
const FILAMENT_DIAMETER_MM = 1.75;
const PLA_DENSITY_G_PER_CM3 = 1.24;
const MM3_PER_CM3 = 1000;
const NANOS_PER_SECOND = 1e9;
const MM_PER_M = 1000;
// Below this, grams keep one decimal so a small print does not read as zero.
const SMALL_GRAMS = 10;

/** Grams of filament in this length, under the stub material above. */
export function filamentGrams(lengthMm: number): number {
  const radius = FILAMENT_DIAMETER_MM / 2;
  return (
    ((Math.PI * radius * radius * lengthMm) / MM3_PER_CM3) *
    PLA_DENSITY_G_PER_CM3
  );
}

export function durationSeconds(duration: Duration | undefined): number {
  if (!duration) return 0;
  return Number(duration.seconds) + duration.nanos / NANOS_PER_SECOND;
}

export function formatMetres(lengthMm: number): string {
  return `${(lengthMm / MM_PER_M).toFixed(1)} m`;
}

export function formatGrams(grams: number): string {
  return grams.toLocaleString(undefined, {
    maximumFractionDigits: grams < SMALL_GRAMS ? 1 : 0,
  });
}

export interface LineTypeRow {
  lineType: LineType;
  /** Its share of the print's time, 0 to 1. */
  timeShare: number;
  /** Grams it uses; unset for travel, which extrudes nothing. */
  grams: number | undefined;
  present: boolean;
}

/** One legend row per line type the print has, plus the ones always listed. */
export function lineTypeRows(summary: SliceSummary): LineTypeRow[] {
  const stats = new Map(
    summary.featureStats.map((stat) => [stat.feature, stat]),
  );
  const totalSeconds = summary.featureStats.reduce(
    (sum, stat) => sum + durationSeconds(stat.time),
    0,
  );
  return LINE_TYPES.flatMap((lineType) => {
    const stat = stats.get(lineType.feature);
    if (!stat && !lineType.alwaysListed) return [];
    return [
      {
        lineType,
        timeShare:
          stat && totalSeconds > 0
            ? durationSeconds(stat.time) / totalSeconds
            : 0,
        grams:
          lineType.feature === ToolpathFeature.TRAVEL
            ? undefined
            : filamentGrams(stat?.filamentMm ?? 0),
        present: stat !== undefined,
      },
    ];
  });
}

export interface ExtruderRow {
  extruder: number;
  grams: number;
}

export function extruderRows(summary: SliceSummary): ExtruderRow[] {
  return summary.extruderStats.map((stat) => ({
    extruder: stat.extruder,
    grams: filamentGrams(stat.filamentMm),
  }));
}

/** The first segment after layer n: the next layer's first, or the end of the print. */
export function layerEnd(toolpaths: Toolpaths, layer: number): number {
  return toolpaths.layerStarts[layer + 1] ?? toolpaths.features.length;
}

export function layerMoves(toolpaths: Toolpaths, layer: number): number {
  return layerEnd(toolpaths, layer) - (toolpaths.layerStarts[layer] ?? 0);
}

export interface LayerDetails {
  zMm: number;
  seconds: number;
  moves: number;
  /** The extruders that extrude on this layer, lowest first. */
  extruders: number[];
}

export function layerDetails(
  toolpaths: Toolpaths,
  layer: number,
): LayerDetails {
  const start = toolpaths.layerStarts[layer] ?? 0;
  const end = layerEnd(toolpaths, layer);
  const extruders = new Set<number>();
  for (let segment = start; segment < end; segment++) {
    if (toolpaths.features[segment] !== ToolpathFeature.TRAVEL) {
      extruders.add(toolpaths.extruders[segment] ?? 0);
    }
  }
  return {
    zMm: toolpaths.layerZ[layer] ?? 0,
    seconds: toolpaths.layerSeconds[layer] ?? 0,
    moves: end - start,
    extruders: [...extruders].sort((a, b) => a - b),
  };
}

/** The line type of the nth move of a layer. */
export function moveFeature(
  toolpaths: Toolpaths,
  layer: number,
  move: number,
): ToolpathFeature {
  const segment = (toolpaths.layerStarts[layer] ?? 0) + move;
  return toolpaths.features[segment] ?? ToolpathFeature.UNSPECIFIED;
}
