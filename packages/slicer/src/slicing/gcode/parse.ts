/**
 * G-code parser: turns a G-code file, from our engine or a student's own slicer, into toolpaths
 * to draw and a summary that means the same whichever slicer made it.
 *
 *   text chunks (streamed, never the whole file in one string)
 *        │
 *        ▼
 *   split into lines ──────────────── a partial last line waits for the next chunk
 *        │
 *        ▼
 *   header? ── first move or 300 lines ──▶ detectDialect(header)
 *        │                                   Cura ─▶ ;TYPE: and ;LAYER: comments are read
 *        │                                   none ─▶ extrusion vs travel, layers from Z
 *        ▼
 *   each line ──┬── ;comment ──────▶ dialect: set the current feature, or mark a new layer
 *               │
 *               ├── G90/G91, M82/M83, G20/G21, G92 ──▶ positioning, extrusion and unit modes
 *               │
 *               └── G0–G3 move ──▶ new position, extruded length (E delta > 0)
 *                                     │
 *                                     ├── extruding ──▶ feature = current feature
 *                                     │                 filament, bounds, layer start
 *                                     └── not ────────▶ feature = TRAVEL
 *                                     │
 *                                     ▼
 *                     ToolpathBuilder.add(from, to, feature, extruder, seconds)
 *                                                    (stops at the segment budget)
 *                     distance and time per feature  (time = length ÷ feed rate)
 *                     filament per feature and extruder (T<n> selects the extruder)
 *        │
 *        ▼
 *   finish ──▶ Toolpaths: typed arrays, drawn in the browser, never sent anywhere
 *          └─▶ SliceSummary: layer count, print time (the header's if stated, else the
 *              estimate), filament, bounds of extruded moves, per-feature and
 *              per-extruder totals
 * Reference: https://reprap.org/wiki/G-code for the G-code commands.
 */
import { SECONDS_PER_MINUTE } from '@armada/ui-kit/format';
import { create } from '@bufbuild/protobuf';
import { DurationSchema } from '@bufbuild/protobuf/wkt';
import {
  BoundingBoxMmSchema,
  Vector3MmSchema,
} from '../../gen/print_preparation/v1/geometry_pb';
import {
  ExtruderStatSchema,
  FeatureStatSchema,
  type SliceSummary,
  SliceSummarySchema,
  ToolpathFeature,
} from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import { SlicerViolationCode } from '../../gen/print_preparation/validation/v1/violation_pb';
import { SlicerJobError, slicerViolation } from '../../validation/violations';
import type { Toolpaths } from '../types';
import { detectDialect, type GcodeDialect } from './dialects';
import { ToolpathBuilder } from './toolpath-builder';

export interface ParsedGcode {
  summary: SliceSummary;
  toolpaths: Toolpaths;
}

export interface ParseOptions {
  segmentBudget: number;
  /** Called with how many characters have been read so far. */
  onRead?: (characters: number) => void;
}

// The header is everything before the first move; this many lines is enough to name the slicer.
const HEADER_LINES = 300;
const MM_PER_INCH = 25.4;
const DEFAULT_FEED_MM_PER_MIN = 1500;
/** One G-code word: a letter, then a signed number such as 10, -0.5 or .25. */
const WORD = /([A-Z])\s*([+-]?(?:\d+\.?\d*|\.\d+))/g;
// Z moves smaller than this are noise, not a new layer.
const LAYER_EPSILON_MM = 1e-4;
// Extruders are stored one byte each in the toolpaths.
const MAX_EXTRUDER = 255;

type Vector = [number, number, number];

/** Reads G-code, streamed as text, into toolpaths to draw and a slicer-independent summary. */
export async function parseGcodeText(
  chunks: AsyncIterable<string> | Iterable<string>,
  options: ParseOptions,
): Promise<ParsedGcode> {
  const state = new GcodeState(options.segmentBudget);
  const header: string[] = [];
  let read = 0;
  let remainder = '';

  const feed = (line: string) => {
    if (state.dialectDecided) {
      state.line(line);
      return;
    }
    header.push(line);
    if (header.length >= HEADER_LINES || /^\s*G[01]\s/.test(line)) {
      state.decide(header.join('\n'));
      header.forEach((each) => state.line(each));
    }
  };

  for await (const chunk of chunks) {
    read += chunk.length;
    const lines = (remainder + chunk).split('\n');
    remainder = lines.pop() ?? '';
    lines.forEach(feed);
    options.onRead?.(read);
  }
  if (remainder) {
    feed(remainder);
  }
  if (!state.dialectDecided) {
    state.decide(header.join('\n'));
    header.forEach((each) => state.line(each));
  }
  return state.finish();
}

class GcodeState {
  private dialect: GcodeDialect | undefined;
  private headerText = '';
  dialectDecided = false;

  private readonly builder: ToolpathBuilder;
  private position: Vector = [0, 0, 0];
  private extruder = 0;
  // The furthest the extruder has pushed. Filament counts only past it, so a purge counts while a
  // retraction, its unretraction and a final retraction change nothing.
  private extruderPeak = 0;
  private absolutePositions = true;
  private absoluteExtrusion = true;
  private unitScale = 1;
  private feedMmPerMin = DEFAULT_FEED_MM_PER_MIN;
  private feature: ToolpathFeature = ToolpathFeature.EXTRUSION_UNKNOWN;
  private layerPending = false;
  private lastLayerZ = -Infinity;
  private moves = 0;
  private tool = 0;

  private filamentMm = 0;
  private readonly min: Vector = [Infinity, Infinity, Infinity];
  private readonly max: Vector = [-Infinity, -Infinity, -Infinity];
  private readonly distance = new Map<ToolpathFeature, number>();
  private readonly seconds = new Map<ToolpathFeature, number>();
  private readonly featureFilament = new Map<ToolpathFeature, number>();
  private readonly toolFilament = new Map<number, number>();

  constructor(segmentBudget: number) {
    this.builder = new ToolpathBuilder(segmentBudget);
  }

  decide(header: string): void {
    this.headerText = header;
    this.dialect = detectDialect(header);
    this.dialectDecided = true;
  }

  line(raw: string): void {
    const semicolon = raw.indexOf(';');
    const code = (semicolon === -1 ? raw : raw.slice(0, semicolon)).trim();
    if (semicolon !== -1) {
      this.comment(raw.slice(semicolon + 1).trim());
    }
    if (!code) {
      return;
    }
    // Words are a letter and a number, with or without spaces between them: G1X10Y10E1 reads
    // the same as G1 X10 Y10 E1.
    const [first, ...words] = [...code.toUpperCase().matchAll(WORD)].map(
      ([, letter = '', number = '']) => ({ letter, number: Number(number) }),
    );
    if (first === undefined) {
      return;
    }
    if (first.letter === 'T') {
      this.selectTool(first.number);
      return;
    }
    const command = `${first.letter}${first.number}`;
    const value = (letter: string): number | undefined => {
      const number = words.find((word) => word.letter === letter)?.number;
      return number !== undefined && Number.isFinite(number)
        ? number
        : undefined;
    };

    switch (command) {
      case 'G0':
      case 'G1':
      case 'G2':
      case 'G3':
        // Arcs are drawn as a straight line to their end point.
        this.move(value('X'), value('Y'), value('Z'), value('E'), value('F'));
        break;
      case 'G20':
        this.unitScale = MM_PER_INCH;
        break;
      case 'G21':
        this.unitScale = 1;
        break;
      case 'G90':
        this.absolutePositions = true;
        this.absoluteExtrusion = true;
        break;
      case 'G91':
        this.absolutePositions = false;
        this.absoluteExtrusion = false;
        break;
      case 'M82':
        this.absoluteExtrusion = true;
        break;
      case 'M83':
        this.absoluteExtrusion = false;
        break;
      case 'G92':
        this.setPosition(value('X'), value('Y'), value('Z'), value('E'));
        break;
    }
  }

  finish(): ParsedGcode {
    if (this.moves === 0) {
      throw new SlicerJobError([
        slicerViolation(
          SlicerViolationCode.UNREADABLE_GCODE,
          'This file has no printer moves, so it is not G-code that can be printed. Check that you chose the sliced file.',
        ),
      ]);
    }
    const estimated = [...this.seconds.values()].reduce((a, b) => a + b, 0);
    const stated = this.dialect?.printTimeSeconds(this.headerText);
    const extruded = this.min.every(Number.isFinite);
    return {
      toolpaths: this.builder.build(),
      summary: create(SliceSummarySchema, {
        slicer:
          this.dialect?.slicer(this.headerText) ??
          unknownSlicer(this.headerText),
        layerCount: this.builder.layerCount,
        printTime: duration(stated ?? estimated),
        filamentLengthMm: this.filamentMm,
        bounds: extruded
          ? create(BoundingBoxMmSchema, {
              min: create(Vector3MmSchema, {
                x: this.min[0],
                y: this.min[1],
                z: this.min[2],
              }),
              max: create(Vector3MmSchema, {
                x: this.max[0],
                y: this.max[1],
                z: this.max[2],
              }),
            })
          : undefined,
        // A feature may use filament without moving, such as a purge in place.
        featureStats: [
          ...new Set([...this.distance.keys(), ...this.featureFilament.keys()]),
        ].map((feature) =>
          create(FeatureStatSchema, {
            feature,
            distanceMm: this.distance.get(feature) ?? 0,
            time: duration(this.seconds.get(feature) ?? 0),
            filamentMm: this.featureFilament.get(feature) ?? 0,
          }),
        ),
        extruderStats: [...this.toolFilament.entries()]
          .sort(([a], [b]) => a - b)
          .map(([extruder, filamentMm]) =>
            create(ExtruderStatSchema, { extruder, filamentMm }),
          ),
      }),
    };
  }

  private comment(text: string): void {
    if (!this.dialect) {
      return;
    }
    if (this.dialect.startsLayer(text)) {
      this.layerPending = true;
    }
    this.feature = this.dialect.feature(text) ?? this.feature;
  }

  private move(
    x: number | undefined,
    y: number | undefined,
    z: number | undefined,
    e: number | undefined,
    f: number | undefined,
  ): void {
    if (f !== undefined) {
      // A feed rate of zero or less moves nothing; keeping the last one keeps times finite.
      if (f > 0) this.feedMmPerMin = f * this.unitScale;
    }
    const from: Vector = [...this.position];
    const to: Vector = [this.axis(0, x), this.axis(1, y), this.axis(2, z)];
    let extruded = 0;
    if (e !== undefined) {
      const next = this.absoluteExtrusion
        ? e * this.unitScale
        : this.extruder + e * this.unitScale;
      extruded = next - this.extruder;
      this.extruder = next;
      if (next > this.extruderPeak) {
        this.addFilament(next - this.extruderPeak);
        this.extruderPeak = next;
      }
    }
    this.position = to;
    const length = Math.hypot(
      to[0] - from[0],
      to[1] - from[1],
      to[2] - from[2],
    );
    if (length === 0) {
      return;
    }
    this.moves++;
    const extruding = extruded > 0;
    if (extruding) {
      this.startLayerIfNeeded(to[2]);
      for (const point of [from, to]) {
        for (let axis = 0; axis < 3; axis++) {
          this.min[axis] = Math.min(
            this.min[axis] ?? Infinity,
            point[axis] ?? 0,
          );
          this.max[axis] = Math.max(
            this.max[axis] ?? -Infinity,
            point[axis] ?? 0,
          );
        }
      }
    }
    const feature = extruding ? this.feature : ToolpathFeature.TRAVEL;
    const seconds = length / (this.feedMmPerMin / SECONDS_PER_MINUTE);
    this.builder.add(from, to, feature, this.tool, seconds);
    this.distance.set(feature, (this.distance.get(feature) ?? 0) + length);
    this.seconds.set(feature, (this.seconds.get(feature) ?? 0) + seconds);
  }

  // Filament goes to the feature and extruder in use, so each total sums to the print's.
  private addFilament(mm: number): void {
    this.filamentMm += mm;
    this.featureFilament.set(
      this.feature,
      (this.featureFilament.get(this.feature) ?? 0) + mm,
    );
    this.toolFilament.set(
      this.tool,
      (this.toolFilament.get(this.tool) ?? 0) + mm,
    );
  }

  private selectTool(number: number): void {
    // A T number that cannot name a stored extruder, such as T1.5 or T300, is ignored.
    if (Number.isInteger(number) && number >= 0 && number <= MAX_EXTRUDER) {
      this.tool = number;
    }
  }

  private startLayerIfNeeded(z: number): void {
    // A slicer that marks its layers starts one at its marker; otherwise a layer starts
    // wherever extrusion first reaches a new height.
    const marked = this.dialect !== undefined;
    if (marked ? this.layerPending : z > this.lastLayerZ + LAYER_EPSILON_MM) {
      this.builder.startLayer(z);
      this.lastLayerZ = z;
      this.layerPending = false;
    }
  }

  private axis(index: 0 | 1 | 2, value: number | undefined): number {
    const current = this.position[index];
    if (value === undefined) {
      return current;
    }
    const scaled = value * this.unitScale;
    return this.absolutePositions ? scaled : current + scaled;
  }

  private setPosition(
    x: number | undefined,
    y: number | undefined,
    z: number | undefined,
    e: number | undefined,
  ): void {
    const scale = this.unitScale;
    this.position = [
      x === undefined ? this.position[0] : x * scale,
      y === undefined ? this.position[1] : y * scale,
      z === undefined ? this.position[2] : z * scale,
    ];
    if (e !== undefined) {
      // The peak moves with the reset, so an unretraction after it still adds nothing.
      this.extruderPeak += e * scale - this.extruder;
      this.extruder = e * scale;
    }
  }
}

function duration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  // Rounding to whole nanoseconds first, so a fraction that rounds up carries into the seconds.
  const totalNanos = Math.round(seconds * 1e9);
  return create(DurationSchema, {
    seconds: BigInt(Math.floor(totalNanos / 1e9)),
    nanos: totalNanos % 1e9,
  });
}

function unknownSlicer(header: string): string {
  return (
    /generated (?:by|with) ([^\r\n]+)/i.exec(header)?.[1]?.trim() ?? 'unknown'
  );
}
