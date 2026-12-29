/**
 * A print's toolpaths in the 3D view, shown layer by layer and move by move.
 *
 *   Toolpaths (one segment per move, in print order)
 *        │ split once by line type and by even or odd layer, keeping each segment's place
 *        ▼
 *   two LineSegments2 per line type ──── hiding a type hides both
 *        │
 *        ├── top of the window: the moves drawn are the mesh's segments before the cut-off move,
 *        │   found by binary search and set as the mesh's instance count, so nothing is uploaded
 *        ├── bottom of the window: a clipping plane just under the lowest layer shown
 *        └── colour: one uniform per mesh, or per-segment colours by extruder (built on first use);
 *            odd layers are shaded towards the background, so neighbouring layers stay apart
 *
 *   ghost: the outer walls above the current layer, dashed and faint
 *   seams: a dot where each outer-wall loop starts, windowed like the lines
 *   marker: the toolhead, at the end of the last move drawn
 *
 * Positions are the G-code's own; the scene moves the whole layer onto the bed.
 */
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineDashedMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Plane,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import type { ColourBy } from '../layers/line-types';
import type { ViewportColours } from './theme-colours';

const FLOATS_PER_SEGMENT = 6;
const COORDINATES_PER_POINT = 3;
const POINTS_PER_SEGMENT = 2;
// Screen pixels, so lines stay readable at every zoom.
const LINE_WIDTH_PX = 2;
const GHOST_DASH_MM = 1.5;
const GHOST_GAP_MM = 1.5;
const GHOST_OPACITY = 0.45;
const MARKER_RADIUS_MM = 0.8;
const MARKER_SEGMENTS = 16;
// Drawn after everything else, so the toolhead is never hidden behind the print.
const MARKER_RENDER_ORDER = 1;
// A clipping plane this far below the bed clips nothing.
const NO_CUT_MM = 1e6;
// How far odd layers' colours move towards the background, 0 to 1.
const ODD_LAYER_SHADE = 0.3;
// Screen pixels, so seams stay findable at every zoom; larger than a line is wide.
const SEAM_SIZE_PX = 7;
// The seam dot is drawn on a small canvas and cut out with an alpha test.
const SEAM_SPRITE_PX = 32;
const SEAM_ALPHA_TEST = 0.5;

/** Which layers and moves to draw, counted from zero. */
export interface LayerWindow {
  bottomLayer: number;
  topLayer: number;
  /** How many of the top layer's moves to draw, from one to all of them. */
  move: number;
}

interface LineGroup {
  feature: ToolpathFeature;
  /** Whether it holds the odd layers, which are shaded. */
  odd: boolean;
  /** Each of its segments' place in the print, in print order. */
  segments: Uint32Array;
  positions: Float32Array;
  mesh: LineSegments2;
  geometry: LineSegmentsGeometry;
  material: LineMaterial;
  coloursBuilt: boolean;
}

export class ToolpathLayer {
  readonly object = new Group();
  /** The extruded part's bounds, in G-code coordinates. */
  readonly bounds = new Box3();
  private readonly groups: LineGroup[] = [];
  private readonly cut = new Plane(new Vector3(0, 0, 1), NO_CUT_MM);
  private readonly ghost:
    LineSegments<BufferGeometry, LineDashedMaterial> | undefined;
  private readonly ghostSegments: Uint32Array | undefined;
  private readonly seams: Points<BufferGeometry, PointsMaterial>;
  private readonly seamSegments: Uint32Array;
  private readonly marker: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly singleExtruder: number | undefined;
  private colourBy: ColourBy = 'line-type';

  constructor(
    private readonly toolpaths: Toolpaths,
    private colours: ViewportColours,
  ) {
    this.singleExtruder = onlyExtruder(toolpaths.extruders);
    this.splitByLineType();
    const outer = outerWalls(toolpaths);
    if (outer.segments.length > 0) {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        'position',
        new BufferAttribute(outer.positions, COORDINATES_PER_POINT),
      );
      this.ghost = new LineSegments(
        geometry,
        new LineDashedMaterial({
          dashSize: GHOST_DASH_MM,
          gapSize: GHOST_GAP_MM,
          transparent: true,
          opacity: GHOST_OPACITY,
        }),
      );
      this.ghost.computeLineDistances();
      this.ghostSegments = outer.segments;
      this.object.add(this.ghost);
    }
    const seams = seamStarts(toolpaths);
    this.seamSegments = seams.segments;
    const seamGeometry = new BufferGeometry();
    seamGeometry.setAttribute(
      'position',
      new BufferAttribute(seams.positions, COORDINATES_PER_POINT),
    );
    const seamMaterial = new PointsMaterial({
      size: SEAM_SIZE_PX,
      sizeAttenuation: false,
      map: dotTexture(),
      alphaTest: SEAM_ALPHA_TEST,
    });
    seamMaterial.clippingPlanes = [this.cut];
    this.seams = new Points(seamGeometry, seamMaterial);
    this.seams.visible = false;
    this.object.add(this.seams);
    this.marker = new Mesh(
      new SphereGeometry(
        MARKER_RADIUS_MM,
        MARKER_SEGMENTS,
        MARKER_SEGMENTS / 2,
      ),
      new MeshBasicMaterial({ depthTest: false }),
    );
    this.marker.renderOrder = MARKER_RENDER_ORDER;
    this.object.add(this.marker);
    this.applyColours();
  }

  get layerCount(): number {
    return this.toolpaths.layerStarts.length;
  }

  setWindow({ bottomLayer, topLayer, move }: LayerWindow) {
    const { layerStarts, layerZ, positions } = this.toolpaths;
    if (this.layerCount === 0) return;
    const top = clamp(topLayer, 0, this.layerCount - 1);
    const bottom = clamp(bottomLayer, 0, top);
    const topStart = layerStarts[top] ?? 0;
    const topEnd = layerStarts[top + 1] ?? this.toolpaths.features.length;
    const end = topStart + clamp(move, 1, Math.max(1, topEnd - topStart));

    for (const group of this.groups) {
      group.geometry.instanceCount = countBelow(group.segments, end);
    }

    // Halfway down to the layer below, so the lowest layer shown is kept whole.
    const bottomZ = layerZ[bottom] ?? 0;
    const belowZ = layerZ[bottom - 1];
    this.cut.constant =
      bottom === 0 || belowZ === undefined
        ? NO_CUT_MM
        : -(bottomZ + belowZ) / 2;

    if (this.ghost && this.ghostSegments) {
      const first = countBelow(this.ghostSegments, topEnd);
      this.ghost.geometry.setDrawRange(
        first * POINTS_PER_SEGMENT,
        (this.ghostSegments.length - first) * POINTS_PER_SEGMENT,
      );
    }
    this.seams.geometry.setDrawRange(0, countBelow(this.seamSegments, end));

    const at = (end - 1) * FLOATS_PER_SEGMENT + COORDINATES_PER_POINT;
    this.marker.position.set(
      positions[at] ?? 0,
      positions[at + 1] ?? 0,
      positions[at + 2] ?? 0,
    );
  }

  setHidden(hidden: ReadonlySet<ToolpathFeature>) {
    for (const group of this.groups) {
      group.mesh.visible = !hidden.has(group.feature);
    }
  }

  setSeamsVisible(visible: boolean) {
    this.seams.visible = visible;
  }

  setGhostVisible(visible: boolean) {
    if (this.ghost) this.ghost.visible = visible;
  }

  setColourBy(colourBy: ColourBy) {
    this.colourBy = colourBy;
    this.applyColours();
  }

  setColours(colours: ViewportColours) {
    this.colours = colours;
    for (const group of this.groups) group.coloursBuilt = false;
    this.applyColours();
  }

  /** The drawing size in CSS pixels, which fixes the lines' width on screen. */
  setResolution(width: number, height: number) {
    for (const group of this.groups)
      group.material.resolution.set(width, height);
  }

  dispose() {
    for (const group of this.groups) {
      group.geometry.dispose();
      group.material.dispose();
    }
    this.ghost?.geometry.dispose();
    this.ghost?.material.dispose();
    this.seams.geometry.dispose();
    this.seams.material.map?.dispose();
    this.seams.material.dispose();
    this.marker.geometry.dispose();
    this.marker.material.dispose();
  }

  private splitByLineType() {
    const { features, positions } = this.toolpaths;
    const odd = oddLayerSegments(this.toolpaths);
    // Each group is keyed by its line type and whether it holds the odd layers.
    const keyOf = (segment: number) =>
      (features[segment] ?? ToolpathFeature.UNSPECIFIED) * 2 +
      (odd[segment] ?? 0);
    const counts = new Map<number, number>();
    for (let segment = 0; segment < features.length; segment++) {
      const key = keyOf(segment);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const filled = new Map<number, number>();
    const byKey = new Map<
      number,
      { segments: Uint32Array; positions: Float32Array }
    >();
    for (const [key, count] of counts) {
      byKey.set(key, {
        segments: new Uint32Array(count),
        positions: new Float32Array(count * FLOATS_PER_SEGMENT),
      });
      filled.set(key, 0);
    }
    const point = new Vector3();
    for (let segment = 0; segment < features.length; segment++) {
      const key = keyOf(segment);
      const target = byKey.get(key);
      const index = filled.get(key) ?? 0;
      if (!target) continue;
      target.segments[index] = segment;
      const from = segment * FLOATS_PER_SEGMENT;
      target.positions.set(
        positions.subarray(from, from + FLOATS_PER_SEGMENT),
        index * FLOATS_PER_SEGMENT,
      );
      filled.set(key, index + 1);
      if (features[segment] !== ToolpathFeature.TRAVEL) {
        this.bounds.expandByPoint(point.fromArray(positions, from));
        this.bounds.expandByPoint(
          point.fromArray(positions, from + COORDINATES_PER_POINT),
        );
      }
    }
    for (const [key, { segments, positions: points }] of byKey) {
      const geometry = new LineSegmentsGeometry();
      geometry.setPositions(points);
      const material = new LineMaterial({
        linewidth: LINE_WIDTH_PX,
        worldUnits: false,
      });
      material.clippingPlanes = [this.cut];
      const mesh = new LineSegments2(geometry, material);
      this.object.add(mesh);
      const feature: ToolpathFeature = key >> 1;
      this.groups.push({
        feature,
        odd: (key & 1) === 1,
        segments,
        positions: points,
        mesh,
        geometry,
        material,
        coloursBuilt: false,
      });
    }
  }

  /** The colour as drawn on this group's layers: odd layers lean towards the background. */
  private shaded(colour: Color, group: LineGroup): Color {
    return group.odd
      ? colour.clone().lerp(this.colours.background, ODD_LAYER_SHADE)
      : colour;
  }

  private applyColours() {
    const { lines, extruders, buildVolume, modelFace, seam } = this.colours;
    if (this.ghost) this.ghost.material.color.copy(buildVolume);
    this.seams.material.color.copy(seam);
    this.marker.material.color.copy(modelFace);
    for (const group of this.groups) {
      const perSegment =
        this.colourBy === 'extruder' && this.singleExtruder === undefined;
      if (perSegment && !group.coloursBuilt) {
        group.geometry.setColors(this.extruderColours(group));
        group.coloursBuilt = true;
      }
      if (group.material.vertexColors !== perSegment) {
        group.material.vertexColors = perSegment;
        group.material.needsUpdate = true;
      }
      const uniform =
        this.colourBy === 'line-type'
          ? lines.get(group.feature)
          : extruderColour(extruders, this.singleExtruder ?? 0);
      // Per-segment colours are multiplied by the uniform, so it is white then.
      if (perSegment) group.material.color.setRGB(1, 1, 1);
      else if (uniform) group.material.color.copy(this.shaded(uniform, group));
    }
  }

  private extruderColours(group: LineGroup): Float32Array {
    const colours = new Float32Array(
      group.segments.length * FLOATS_PER_SEGMENT,
    );
    for (let index = 0; index < group.segments.length; index++) {
      const extruder =
        this.toolpaths.extruders[group.segments[index] ?? 0] ?? 0;
      const base = extruderColour(this.colours.extruders, extruder);
      if (!base) continue;
      const colour = this.shaded(base, group);
      const at = index * FLOATS_PER_SEGMENT;
      colour.toArray(colours, at);
      colour.toArray(colours, at + COORDINATES_PER_POINT);
    }
    return colours;
  }
}

/** One entry per segment: 1 where it lies on an odd layer, counted from zero, else 0. */
function oddLayerSegments({ features, layerStarts }: Toolpaths): Uint8Array {
  const odd = new Uint8Array(features.length);
  for (let layer = 1; layer < layerStarts.length; layer += 2) {
    const start = layerStarts[layer] ?? features.length;
    const end = layerStarts[layer + 1] ?? features.length;
    odd.fill(1, start, end);
  }
  return odd;
}

/** The outer walls alone, in print order, for the ghost. */
function outerWalls({ features, positions }: Toolpaths) {
  return pick(positions, features, (segment) => {
    return features[segment] === ToolpathFeature.OUTER_WALL;
  });
}

/**
 * Where each outer-wall loop starts, which is where its seam lies: an outer-wall move that follows
 * any other kind of move. One point per seam, at the start of that move.
 */
function seamStarts({ features, positions }: Toolpaths) {
  const starts = pick(
    positions,
    features,
    (segment) =>
      features[segment] === ToolpathFeature.OUTER_WALL &&
      features[segment - 1] !== ToolpathFeature.OUTER_WALL,
  );
  const points = new Float32Array(
    starts.segments.length * COORDINATES_PER_POINT,
  );
  for (let index = 0; index < starts.segments.length; index++) {
    points.set(
      starts.positions.subarray(
        index * FLOATS_PER_SEGMENT,
        index * FLOATS_PER_SEGMENT + COORDINATES_PER_POINT,
      ),
      index * COORDINATES_PER_POINT,
    );
  }
  return { segments: starts.segments, positions: points };
}

/** The segments that pass the test, in print order, with their positions. */
function pick(
  positions: Float32Array,
  features: Uint8Array,
  keep: (segment: number) => boolean,
) {
  const kept: number[] = [];
  for (let segment = 0; segment < features.length; segment++) {
    if (keep(segment)) kept.push(segment);
  }
  const segments = Uint32Array.from(kept);
  const picked = new Float32Array(segments.length * FLOATS_PER_SEGMENT);
  segments.forEach((segment, index) => {
    const from = segment * FLOATS_PER_SEGMENT;
    picked.set(
      positions.subarray(from, from + FLOATS_PER_SEGMENT),
      index * FLOATS_PER_SEGMENT,
    );
  });
  return { segments, positions: picked };
}

/** A white disc on a transparent square, so points draw as round dots in their material's colour. */
function dotTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SEAM_SPRITE_PX;
  canvas.height = SEAM_SPRITE_PX;
  const context = canvas.getContext('2d');
  if (context) {
    const radius = SEAM_SPRITE_PX / 2;
    context.fillStyle = 'white'; // theme-check: allow a mask, tinted by the theme's seam colour
    context.beginPath();
    context.arc(radius, radius, radius, 0, Math.PI * 2);
    context.fill();
  }
  return new CanvasTexture(canvas);
}

function extruderColour(colours: readonly Color[], extruder: number) {
  return colours[extruder % colours.length];
}

/** The one extruder every segment uses, or nothing when the print uses several. */
function onlyExtruder(extruders: Uint8Array): number | undefined {
  const first = extruders[0] ?? 0;
  return extruders.every((extruder) => extruder === first) ? first : undefined;
}

/** How many of these ascending values are below the limit. */
function countBelow(values: Uint32Array, limit: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] ?? 0) < limit) low = middle + 1;
    else high = middle;
  }
  return low;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
