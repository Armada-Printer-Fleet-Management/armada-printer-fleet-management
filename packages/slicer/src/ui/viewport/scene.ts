/**
 * The 3D view's scene: bed, build volume, and either the model or its toolpaths (ToolpathLayer),
 * drawn with three.js on demand.
 *
 *   React (SlicerViewport) ──set*()──▶ SlicerScene ──requestRender()──▶ one frame on next paint
 *                                        ▲   │
 *          OrbitControls 'change' ───────┘   └─ reads colours from theme tokens (theme-colours.ts)
 *
 * Printer axes are kept: Z is up, Y runs front to back. The origin is the bed centre, where the
 * engine centres a model's footprint, so what is drawn is where it will print.
 */
import {
  BoxGeometry,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import type { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import type { Toolpaths } from '../../slicing/types';
import type { ColourBy } from '../layers/line-types';
import type { LoadedModel } from '../model/load-model';
import { modelEdges } from './model-edges';
import { readViewportColours, type ViewportColours } from './theme-colours';
import { type LayerWindow, ToolpathLayer } from './toolpath-layer';

const GRID_SPACING_MM = 20;
// Lets the last grid line through when the bed size is not a whole number of grid spaces.
const GRID_ROUNDING_MM = 1e-6;
// The plate sits under the grid, and both just under the model's base, so neither flickers
// through the other where they meet.
const PLATE_BELOW_BED_MM = 0.05;
const GRID_BELOW_BED_MM = 0.02;
const COORDINATES_PER_POINT = 3;
const VOLUME_DASH_MM = 4;
const VOLUME_GAP_MM = 3;

const FIELD_OF_VIEW_DEGREES = 35;
// Leaves 8% of room around whatever is framed.
const FIT_MARGIN = 1.08;
const FLY_MS = 300;
// Cubic ease-out: the camera starts quickly and settles gently.
const EASE_OUT_POWER = 3;
// Depth range, in proportion to the framing distance: wide enough to keep the whole scene in
// view while zooming, narrow enough to keep depth testing precise.
const CLOSEST_DRAWN_MM = 0.1;
const NEAR_PLANE_SHARE_OF_DISTANCE = 1 / 100;
const FAR_PLANE_TIMES_DISTANCE = 20;
// Zoom limits, in proportion to the framing distance. Zoom scales the distance, so without a floor
// it shrinks towards zero, where zooming out again barely moves. The floor stays well beyond the
// near plane, so what the camera looks at is never clipped away.
const ZOOM_IN_SHARE_OF_DISTANCE = 1 / 20;
const ZOOM_OUT_TIMES_DISTANCE = 8;
// Seen from the front right and above, as slicers open a model.
const DEFAULT_VIEW_DEGREES_RIGHT_OF_FRONT = 35;
const DEFAULT_VIEW_DEGREES_ABOVE_BED = 30;
const DEFAULT_DIRECTION = directionFromBed(
  DEFAULT_VIEW_DEGREES_RIGHT_OF_FRONT,
  DEFAULT_VIEW_DEGREES_ABOVE_BED,
);
// Faces turned towards the light take the lightest model colour. It sits higher than the
// camera, so tops read lighter than the sides facing the viewer.
const LIGHT_DEGREES_RIGHT_OF_FRONT = 30;
const LIGHT_DEGREES_ABOVE_BED = 50;
const LIGHT_DIRECTION = directionFromBed(
  LIGHT_DEGREES_RIGHT_OF_FRONT,
  LIGHT_DEGREES_ABOVE_BED,
);
// Where faces meet at more than this angle, the model draws an edge line; flatter seams between
// triangles of one curved surface draw none.
const MODEL_EDGE_DEGREES = 30;
// With nothing to frame, frame a box this size.
const EMPTY_FRAME_MM = 200;
// Red, green and blue for each vertex.
const COLOUR_CHANNELS = 3;

/** What the view shows: the model, or the toolpaths of its G-code layer by layer. */
export type SlicerView = 'model' | 'layers';

/** The space a printer can print in, in millimetres. */
export interface BuildVolume {
  widthMm: number;
  depthMm: number;
  heightMm: number;
}

export class SlicerScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  // Aspect, near and far are set by resize() and fit().
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW_DEGREES);
  private readonly controls: OrbitControls;
  private readonly cut = new Plane(new Vector3(0, 0, -1), 0);
  private readonly bed: Object3D[] = [];
  private buildVolume: BuildVolume | undefined;
  private volumeOutline: LineSegments | undefined;
  private volumeVisible = true;
  private cutFraction: number | undefined;
  private model: LoadedModel | undefined;
  private modelMesh: Mesh<BufferGeometry, MeshBasicMaterial> | undefined;
  private view: SlicerView = 'model';
  private toolpaths: ToolpathLayer | undefined;
  private layerWindow: LayerWindow | undefined;
  private hiddenLines: ReadonlySet<ToolpathFeature> = new Set();
  private seamsVisible = false;
  private ghostVisible = false;
  private edgesVisible = true;
  private colourBy: ColourBy = 'line-type';
  private modelEdges:
    LineSegments<BufferGeometry, LineBasicMaterial> | undefined;
  private edgesJob: AbortController | undefined;
  private readonly size = { width: 1, height: 1 };
  private colours: ViewportColours;
  private frame = 0;
  private flight = 0;
  private disposed = false;

  /** Throws when the browser cannot draw WebGL. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly reducedMotion: () => boolean,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true;
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    // Scrolling zooms towards whatever is under the pointer, as desktop slicers do.
    this.controls.zoomToCursor = true;
    this.controls.listenToKeyEvents(canvas);
    this.controls.addEventListener('change', () => this.requestRender());
    this.colours = readViewportColours(canvas);
    this.applyColours();
    this.fit(false);
  }

  resize(width: number, height: number) {
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.size.width = width;
    this.size.height = height;
    this.toolpaths?.setResolution(width, height);
    this.requestRender();
  }

  /** Shows the model or the toolpaths. In the layer view the arrow keys step layers, not the camera. */
  setView(view: SlicerView) {
    if (view === this.view) return;
    this.view = view;
    if (view === 'layers') this.controls.stopListenToKeyEvents();
    else this.controls.listenToKeyEvents(this.canvas);
    this.applyView();
    this.fit(false);
  }

  /** Draws a print's toolpaths in the layer view, replacing any shown before. */
  setToolpaths(toolpaths: Toolpaths | undefined) {
    if (this.toolpaths) {
      this.scene.remove(this.toolpaths.object);
      this.toolpaths.dispose();
      this.toolpaths = undefined;
    }
    if (toolpaths) {
      const layer = new ToolpathLayer(toolpaths, this.colours);
      layer.setResolution(this.size.width, this.size.height);
      layer.setHidden(this.hiddenLines);
      layer.setSeamsVisible(this.seamsVisible);
      layer.setGhostVisible(this.ghostVisible);
      layer.setColourBy(this.colourBy);
      if (this.layerWindow) layer.setWindow(this.layerWindow);
      this.toolpaths = layer;
      this.placeToolpaths();
      this.scene.add(layer.object);
    }
    this.applyView();
    if (this.view === 'layers') this.fit(false);
    this.renderWhenCompiled();
  }

  setLayerWindow(window: LayerWindow) {
    this.layerWindow = window;
    this.toolpaths?.setWindow(window);
    this.requestRender();
  }

  setHiddenLines(hidden: ReadonlySet<ToolpathFeature>) {
    this.hiddenLines = hidden;
    this.toolpaths?.setHidden(hidden);
    this.requestRender();
  }

  setSeamsVisible(visible: boolean) {
    this.seamsVisible = visible;
    this.toolpaths?.setSeamsVisible(visible);
    this.requestRender();
  }

  /** Shows or hides the faint outline of the layers above the current one. */
  setGhostVisible(visible: boolean) {
    this.ghostVisible = visible;
    this.toolpaths?.setGhostVisible(visible);
    this.requestRender();
  }

  /** Shows or hides the lines drawn along the model's sharp edges. */
  setEdgesVisible(visible: boolean) {
    this.edgesVisible = visible;
    if (this.modelEdges) this.modelEdges.visible = visible;
    this.requestRender();
  }

  setColourBy(colourBy: ColourBy) {
    this.colourBy = colourBy;
    this.toolpaths?.setColourBy(colourBy);
    this.renderWhenCompiled();
  }

  private applyView() {
    if (this.modelMesh) this.modelMesh.visible = this.view === 'model';
    if (this.toolpaths) this.toolpaths.object.visible = this.view === 'layers';
    this.requestRender();
  }

  /**
   * Moves the toolpaths onto the bed. G-code puts its origin at the bed's front-left corner, where
   * the scene's origin is the bed centre. Without a printer, the print is centred instead.
   */
  private placeToolpaths() {
    const layer = this.toolpaths;
    if (!layer) return;
    if (this.buildVolume) {
      layer.object.position.set(
        -this.buildVolume.widthMm / 2,
        -this.buildVolume.depthMm / 2,
        0,
      );
    } else if (!layer.bounds.isEmpty()) {
      const centre = layer.bounds.getCenter(new Vector3());
      layer.object.position.set(-centre.x, -centre.y, 0);
    }
  }

  setBuildVolume(volume: BuildVolume | undefined) {
    const changed =
      volume?.widthMm !== this.buildVolume?.widthMm ||
      volume?.depthMm !== this.buildVolume?.depthMm ||
      volume?.heightMm !== this.buildVolume?.heightMm;
    if (!changed) return;
    this.buildVolume = volume;
    this.clearBed();
    if (volume) this.drawBed(volume);
    this.placeToolpaths();
    this.fit(false);
    this.renderWhenCompiled();
  }

  setBuildVolumeVisible(visible: boolean) {
    this.volumeVisible = visible;
    if (this.volumeOutline) this.volumeOutline.visible = visible;
    this.requestRender();
  }

  /** Shows the model, framed from the default view. The model's geometry is drawn as given. */
  setModel(model: LoadedModel | undefined) {
    if (model === this.model) return;
    this.edgesJob?.abort();
    this.edgesJob = undefined;
    this.canvas.removeAttribute('aria-busy');
    if (this.modelMesh) {
      this.scene.remove(this.modelMesh);
      this.modelMesh.geometry.dispose();
      this.modelMesh.material.dispose();
      this.modelEdges?.geometry.dispose();
      this.modelEdges?.material.dispose();
      this.modelMesh = undefined;
      this.modelEdges = undefined;
    }
    this.model = model;
    if (model) {
      this.modelMesh = new Mesh(
        model.geometry,
        // Faces sit a hair deeper than their edge lines, so the lines never flicker through them.
        new MeshBasicMaterial({
          vertexColors: true,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      this.drawEdges(model);
      this.shadeModel();
      this.applyCut();
      this.modelMesh.visible = this.view === 'model';
      this.scene.add(this.modelMesh);
    }
    this.fit(false);
    this.renderWhenCompiled();
  }

  /** Adds the model's sharp edges once a worker has found them; the model shows without them first. */
  private drawEdges(model: LoadedModel) {
    const positions = model.geometry.getAttribute('position').array;
    if (!(positions instanceof Float32Array)) return;
    const job = new AbortController();
    this.edgesJob = job;
    // Busy until the edges arrive, so assistive tech and tests know the picture is still changing.
    this.canvas.setAttribute('aria-busy', 'true');
    void modelEdges(positions, MODEL_EDGE_DEGREES, job.signal).then((edges) => {
      if (this.edgesJob === job) this.canvas.removeAttribute('aria-busy');
      if (!edges || job.signal.aborted || this.disposed || !this.modelMesh) {
        return;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        'position',
        new BufferAttribute(edges, COORDINATES_PER_POINT),
      );
      const material = new LineBasicMaterial({ color: this.colours.modelEdge });
      material.clippingPlanes = this.modelMesh.material.clippingPlanes;
      // A child of the mesh, so it shows and hides with the model.
      this.modelEdges = new LineSegments(geometry, material);
      this.modelEdges.visible = this.edgesVisible;
      this.modelMesh.add(this.modelEdges);
      this.renderWhenCompiled();
    });
  }

  /** Hides the model above this share of its height, 0 to 1, or shows all of it. */
  setCrossSection(fraction: number | undefined) {
    this.cutFraction = fraction;
    this.applyCut();
  }

  private applyCut() {
    const fraction = this.cutFraction;
    if (!this.modelMesh || !this.model) return;
    const material = this.modelMesh.material;
    const wasCut = (material.clippingPlanes?.length ?? 0) > 0;
    if (fraction !== undefined) {
      const [, , heightMm] = this.model.sizeMm;
      this.cut.constant = heightMm * fraction;
    }
    // Moving the plane needs only a new frame; turning the cut on or off changes the shader.
    if (wasCut !== (fraction !== undefined)) {
      const planes = fraction === undefined ? [] : [this.cut];
      material.clippingPlanes = planes;
      material.needsUpdate = true;
      if (this.modelEdges) {
        this.modelEdges.material.clippingPlanes = planes;
        this.modelEdges.material.needsUpdate = true;
      }
      this.renderWhenCompiled();
    } else {
      this.requestRender();
    }
  }

  /** Frames the bed and model from the default direction. */
  fit(animate = true) {
    const subject = this.subject();
    this.flyTo(DEFAULT_DIRECTION, subject, animate);
  }

  /** Re-reads the theme's colours, after the theme or brand changed. */
  refreshColours() {
    this.colours = readViewportColours(this.canvas);
    this.applyColours();
    this.renderWhenCompiled();
  }

  dispose() {
    this.disposed = true;
    this.edgesJob?.abort();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.flight);
    this.controls.dispose();
    if (this.toolpaths) {
      // Its line materials are not ones release() knows, so it frees itself.
      this.scene.remove(this.toolpaths.object);
      this.toolpaths.dispose();
    }
    this.scene.traverse(release);
    this.renderer.dispose();
  }

  private requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderer.render(this.scene, this.camera);
    });
  }

  /**
   * Draws again once new materials have compiled. Browsers compile shaders in the background, and
   * an object whose shader is not ready yet is left out of the frame; drawing only on demand, no
   * later frame would bring it back.
   */
  private renderWhenCompiled() {
    this.requestRender();
    this.renderer.compileAsync(this.scene, this.camera).then(
      () => {
        if (!this.disposed) this.requestRender();
      },
      () => undefined,
    );
  }

  private flyTo(direction: Vector3, subject: Sphere, animate: boolean) {
    cancelAnimationFrame(this.flight);
    const distance = this.distanceToFit(subject.radius);
    const endTarget = subject.center.clone();
    const endPosition = endTarget.clone().addScaledVector(direction, distance);
    this.camera.near = Math.max(
      CLOSEST_DRAWN_MM,
      distance * NEAR_PLANE_SHARE_OF_DISTANCE,
    );
    this.camera.far = distance * FAR_PLANE_TIMES_DISTANCE;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = distance * ZOOM_IN_SHARE_OF_DISTANCE;
    this.controls.maxDistance = distance * ZOOM_OUT_TIMES_DISTANCE;

    const startTarget = this.controls.target.clone();
    const startPosition = this.camera.position.clone();
    const set = (progress: number) => {
      const eased = 1 - (1 - progress) ** EASE_OUT_POWER;
      this.controls.target.lerpVectors(startTarget, endTarget, eased);
      this.camera.position.lerpVectors(startPosition, endPosition, eased);
      this.controls.update();
      this.requestRender();
    };
    if (!animate || this.reducedMotion()) {
      set(1);
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / FLY_MS);
      set(progress);
      if (progress < 1) this.flight = requestAnimationFrame(step);
    };
    this.flight = requestAnimationFrame(step);
  }

  private distanceToFit(radius: number) {
    // Half-angles of the view, up and across: a sphere fits when it fills the narrower one.
    const halfVertical = MathUtils.degToRad(this.camera.fov) / 2;
    const halfHorizontal = Math.atan(
      Math.tan(halfVertical) * this.camera.aspect,
    );
    return (
      (radius * FIT_MARGIN) / Math.sin(Math.min(halfVertical, halfHorizontal))
    );
  }

  private subject(): Sphere {
    const box = new Box3();
    if (this.buildVolume) {
      const { widthMm, depthMm, heightMm } = this.buildVolume;
      box.expandByPoint(new Vector3(-widthMm / 2, -depthMm / 2, 0));
      box.expandByPoint(new Vector3(widthMm / 2, depthMm / 2, heightMm));
    }
    const modelBox = this.model?.geometry.boundingBox;
    if (modelBox && this.view === 'model') box.union(modelBox);
    const printed = this.toolpaths?.bounds;
    if (printed && !printed.isEmpty() && this.view === 'layers') {
      box.union(
        printed
          .clone()
          .translate(this.toolpaths?.object.position ?? new Vector3()),
      );
    }
    if (box.isEmpty()) {
      const half = EMPTY_FRAME_MM / 2;
      box.set(new Vector3(-half, -half, 0), new Vector3(half, half, half));
    }
    return box.getBoundingSphere(new Sphere());
  }

  private drawBed({ widthMm, depthMm, heightMm }: BuildVolume) {
    const plate = new Mesh(
      new PlaneGeometry(widthMm, depthMm),
      new MeshBasicMaterial({ color: this.colours.plate }),
    );
    plate.position.z = -PLATE_BELOW_BED_MM;

    const points: number[] = [];
    const left = -widthMm / 2;
    const front = -depthMm / 2;
    for (let x = 0; x <= widthMm + GRID_ROUNDING_MM; x += GRID_SPACING_MM) {
      points.push(left + x, front, 0, left + x, -front, 0);
    }
    for (let y = 0; y <= depthMm + GRID_ROUNDING_MM; y += GRID_SPACING_MM) {
      points.push(left, front + y, 0, -left, front + y, 0);
    }
    const gridGeometry = new BufferGeometry();
    gridGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(points, COORDINATES_PER_POINT),
    );
    const grid = new LineSegments(
      gridGeometry,
      new LineBasicMaterial({ color: this.colours.plateGrid }),
    );
    grid.position.z = -GRID_BELOW_BED_MM;

    const volume = new LineSegments(
      new EdgesGeometry(new BoxGeometry(widthMm, depthMm, heightMm)),
      new LineDashedMaterial({
        color: this.colours.buildVolume,
        dashSize: VOLUME_DASH_MM,
        gapSize: VOLUME_GAP_MM,
      }),
    );
    volume.position.z = heightMm / 2;
    volume.computeLineDistances();
    volume.visible = this.volumeVisible;
    this.volumeOutline = volume;

    this.bed.push(plate, grid, volume);
    this.scene.add(plate, grid, volume);
  }

  private clearBed() {
    for (const object of this.bed) {
      this.scene.remove(object);
      release(object);
    }
    this.bed.length = 0;
    this.volumeOutline = undefined;
  }

  private applyColours() {
    this.scene.background = this.colours.background;
    if (this.buildVolume) {
      this.clearBed();
      this.drawBed(this.buildVolume);
    }
    this.shadeModel();
    this.modelEdges?.material.color.copy(this.colours.modelEdge);
    this.toolpaths?.setColours(this.colours);
  }

  /**
   * Colours each face by how directly it faces the light, between the theme's shade, side and face
   * colours. No lights are used, so the model shows exactly the theme's colours.
   */
  private shadeModel() {
    const geometry = this.modelMesh?.geometry;
    const normals = geometry?.getAttribute('normal');
    if (!geometry || !normals) return;
    const { modelShade, modelSide, modelFace } = this.colours;
    const colours = new Float32Array(normals.count * COLOUR_CHANNELS);
    const normal = new Vector3();
    const colour = new Color();
    for (let vertex = 0; vertex < normals.count; vertex++) {
      normal.fromBufferAttribute(normals, vertex);
      // The cosine between the normal and the light runs from -1 (facing away) to 1 (facing it).
      const facingLight = normal.dot(LIGHT_DIRECTION);
      if (facingLight < 0) {
        colour.lerpColors(modelShade, modelSide, facingLight + 1);
      } else {
        colour.lerpColors(modelSide, modelFace, facingLight);
      }
      colours.set([colour.r, colour.g, colour.b], vertex * COLOUR_CHANNELS);
    }
    geometry.setAttribute(
      'color',
      new BufferAttribute(colours, COLOUR_CHANNELS),
    );
  }
}

/**
 * The unit direction from the bed centre towards a point seen this far round to the right of the
 * printer's front and this high above the bed. The front is -Y, right is +X and up is +Z.
 */
function directionFromBed(
  degreesRightOfFront: number,
  degreesAboveBed: number,
): Vector3 {
  const round = MathUtils.degToRad(degreesRightOfFront);
  const up = MathUtils.degToRad(degreesAboveBed);
  const acrossBed = Math.cos(up);
  return new Vector3(
    acrossBed * Math.sin(round),
    -acrossBed * Math.cos(round),
    Math.sin(up),
  );
}

/** Frees an object's GPU buffers. three uploads them again if the object is drawn later. */
function release(object: Object3D) {
  if (object instanceof Mesh || object instanceof LineSegments) {
    const geometry: unknown = object.geometry;
    if (geometry instanceof BufferGeometry) geometry.dispose();
    const material: unknown = object.material;
    if (
      material instanceof MeshBasicMaterial ||
      material instanceof LineBasicMaterial
    ) {
      material.dispose();
    }
  }
}
