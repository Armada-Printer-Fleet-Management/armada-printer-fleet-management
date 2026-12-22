import { SlicerViolationCode } from '../../gen/print_preparation/validation/v1/violation_pb';
import { SlicerJobError, slicerViolation } from '../../validation/violations';
import type { Toolpaths } from '../types';

const FLOATS_PER_SEGMENT = 6;
const INITIAL_SEGMENTS = 1 << 16;

/** Packs moves into the typed arrays a renderer draws from, growing them as it goes. */
export class ToolpathBuilder {
  private positions = new Float32Array(INITIAL_SEGMENTS * FLOATS_PER_SEGMENT);
  private features = new Uint8Array(INITIAL_SEGMENTS);
  private extruders = new Uint8Array(INITIAL_SEGMENTS);
  private readonly layerStarts: number[] = [];
  private readonly layerZ: number[] = [];
  private readonly layerSeconds: number[] = [];
  private count = 0;

  constructor(private readonly segmentBudget: number) {}

  get layerCount(): number {
    return this.layerStarts.length;
  }

  startLayer(z: number): void {
    this.layerStarts.push(this.count);
    this.layerZ.push(z);
    this.layerSeconds.push(0);
  }

  add(
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    feature: number,
    extruder: number,
    seconds: number,
  ): void {
    if (this.count >= this.segmentBudget) {
      throw new SlicerJobError([
        slicerViolation(
          SlicerViolationCode.GCODE_TOO_LARGE,
          `This G-code has more than ${this.segmentBudget.toLocaleString()} moves, too many to show. Slice it with fewer details, such as a larger layer height.`,
        ),
      ]);
    }
    if (this.count === this.features.length) {
      this.grow();
    }
    const at = this.count * FLOATS_PER_SEGMENT;
    const positions = this.positions;
    positions[at] = from[0];
    positions[at + 1] = from[1];
    positions[at + 2] = from[2];
    positions[at + 3] = to[0];
    positions[at + 4] = to[1];
    positions[at + 5] = to[2];
    this.features[this.count] = feature;
    this.extruders[this.count] = extruder;
    const layer = this.layerSeconds.length - 1;
    if (layer >= 0) {
      this.layerSeconds[layer] = (this.layerSeconds[layer] ?? 0) + seconds;
    }
    this.count++;
  }

  build(): Toolpaths {
    // Views over the filled part rather than copies, so the largest arrays are never held twice.
    return {
      positions: this.positions.subarray(0, this.count * FLOATS_PER_SEGMENT),
      features: this.features.subarray(0, this.count),
      extruders: this.extruders.subarray(0, this.count),
      layerStarts: Uint32Array.from(this.layerStarts),
      layerZ: Float32Array.from(this.layerZ),
      layerSeconds: Float32Array.from(this.layerSeconds),
    };
  }

  private grow(): void {
    const segments = Math.min(this.features.length * 2, this.segmentBudget);
    const positions = new Float32Array(segments * FLOATS_PER_SEGMENT);
    positions.set(this.positions);
    const features = new Uint8Array(segments);
    features.set(this.features);
    const extruders = new Uint8Array(segments);
    extruders.set(this.extruders);
    this.positions = positions;
    this.features = features;
    this.extruders = extruders;
  }
}
