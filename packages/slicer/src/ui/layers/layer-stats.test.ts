// @vitest-environment node
import { create } from '@bufbuild/protobuf';
import { DurationSchema } from '@bufbuild/protobuf/wkt';
import { describe, expect, test } from 'vitest';

import {
  FeatureStatSchema,
  SliceSummarySchema,
  ToolpathFeature,
} from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import { filamentGrams, layerDetails, lineTypeRows } from './layer-stats';

// 1.75 mm PLA at 1.24 g/cm³ weighs "about 2.98 grams per meter". Source:
// https://sanix3d.com/filament-weight-to-length-calculator/ (FAQ).
const GRAMS_PER_METRE_PLA_175 = 2.98;

const stat = (feature: ToolpathFeature, seconds: number, filamentMm: number) =>
  create(FeatureStatSchema, {
    feature,
    time: create(DurationSchema, { seconds: BigInt(seconds) }),
    filamentMm,
  });

describe('filamentGrams', () => {
  test('a metre of filament weighs what a metre of 1.75 mm PLA does', () => {
    expect(filamentGrams(1000)).toBeCloseTo(GRAMS_PER_METRE_PLA_175, 2);
  });
});

describe('lineTypeRows', () => {
  const summary = create(SliceSummarySchema, {
    featureStats: [
      stat(ToolpathFeature.OUTER_WALL, 30, 1000),
      stat(ToolpathFeature.TRAVEL, 10, 0),
    ],
  });
  const rows = lineTypeRows(summary);
  const row = (feature: ToolpathFeature) =>
    rows.find((each) => each.lineType.feature === feature);

  test('each line type takes its share of the print time', () => {
    expect(row(ToolpathFeature.OUTER_WALL)?.timeShare).toBeCloseTo(0.75);
    expect(row(ToolpathFeature.TRAVEL)?.timeShare).toBeCloseTo(0.25);
  });

  test('travel has no grams, since it extrudes nothing', () => {
    expect(row(ToolpathFeature.OUTER_WALL)?.grams).toBeCloseTo(
      GRAMS_PER_METRE_PLA_175,
      2,
    );
    expect(row(ToolpathFeature.TRAVEL)?.grams).toBeUndefined();
  });

  test('a line type always listed but absent from the print is marked not present', () => {
    expect(row(ToolpathFeature.INFILL)?.present).toBe(false);
    expect(row(ToolpathFeature.OUTER_WALL)?.present).toBe(true);
    expect(row(ToolpathFeature.PRIME_TOWER)).toBeUndefined();
  });
});

describe('layerDetails', () => {
  // Layer 1 holds segments 2 to 4: extruder 2 and 0 extrude, and a travel on extruder 1 does not.
  const toolpaths: Toolpaths = {
    positions: new Float32Array(5 * 6),
    features: Uint8Array.from([
      ToolpathFeature.OUTER_WALL,
      ToolpathFeature.TRAVEL,
      ToolpathFeature.INFILL,
      ToolpathFeature.TRAVEL,
      ToolpathFeature.OUTER_WALL,
    ]),
    extruders: Uint8Array.from([0, 0, 2, 1, 0]),
    layerStarts: Uint32Array.from([0, 2]),
    layerZ: Float32Array.from([0.2, 0.4]),
    layerSeconds: Float32Array.from([3, 7.5]),
  };

  test('a layer reports its height, time, moves and the extruders that extrude on it', () => {
    const details = layerDetails(toolpaths, 1);

    expect(details.zMm).toBeCloseTo(0.4);
    expect(details.seconds).toBe(7.5);
    expect(details.moves).toBe(3);
    expect(details.extruders).toEqual([0, 2]);
  });
});
