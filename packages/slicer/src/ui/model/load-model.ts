import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

import { SlicerViolationCode } from '../../gen/print_preparation/validation/v1/violation_pb';
import { meshFormat, type MeshFormat } from '../../slicing/mesh';
import { SlicerJobError, slicerViolation } from '../../validation/violations';

const MM3_PER_CM3 = 1000;
const COORDINATES_PER_VERTEX = 3;
const VERTICES_PER_TRIANGLE = 3;
const COORDINATES_PER_TRIANGLE = COORDINATES_PER_VERTEX * VERTICES_PER_TRIANGLE;
// A tetrahedron's volume is one sixth of the parallelepiped its three edge vectors span.
const TETRAHEDRA_PER_PARALLELEPIPED = 6;

/** A model ready to draw, placed as the engine places it: footprint centred, resting on the bed. */
export interface LoadedModel {
  format: MeshFormat;
  /** Non-indexed triangles in millimetres, origin at the centre of the footprint on the bed. */
  geometry: BufferGeometry;
  sizeMm: readonly [number, number, number];
  volumeCm3: number;
  triangles: number;
}

/** Reads an STL or OBJ, chosen by its content as the engine does. */
export async function loadModel(
  source: Blob | Uint8Array,
): Promise<LoadedModel> {
  const bytes =
    source instanceof Uint8Array
      ? source
      : new Uint8Array(await source.arrayBuffer());
  const format = meshFormat(bytes);
  let geometry: BufferGeometry;
  try {
    geometry =
      format === 'obj'
        ? readObj(bytes)
        : new STLLoader().parse(copyBuffer(bytes));
  } catch {
    throw unreadable();
  }
  return place(format, geometry);
}

// STLLoader reads the whole ArrayBuffer, so a view into a larger buffer needs its own copy.
function copyBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}

function readObj(bytes: Uint8Array): BufferGeometry {
  const parts: Float32Array[] = [];
  new OBJLoader().parse(new TextDecoder().decode(bytes)).traverse((object) => {
    if (object instanceof Mesh && object.geometry instanceof BufferGeometry) {
      const source = object.geometry;
      const geometry = source.index ? source.toNonIndexed() : source;
      const position: unknown = geometry.getAttribute('position');
      if (position instanceof BufferAttribute) {
        parts.push(Float32Array.from(position.array));
      }
    }
  });
  const merged = new Float32Array(
    parts.reduce((sum, part) => sum + part.length, 0),
  );
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(merged, COORDINATES_PER_VERTEX),
  );
  return geometry;
}

function place(format: MeshFormat, source: BufferGeometry): LoadedModel {
  const geometry = source.index ? source.toNonIndexed() : source;
  const position = geometry.getAttribute('position');
  const triangles = position
    ? Math.floor(position.count / VERTICES_PER_TRIANGLE)
    : 0;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (
    !position ||
    triangles === 0 ||
    !box ||
    !Number.isFinite(box.min.x + box.max.x)
  ) {
    throw unreadable();
  }
  geometry.translate(
    -(box.min.x + box.max.x) / 2,
    -(box.min.y + box.max.y) / 2,
    -box.min.z,
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return {
    format,
    geometry,
    sizeMm: [
      box.max.x - box.min.x,
      box.max.y - box.min.y,
      box.max.z - box.min.z,
    ],
    volumeCm3: enclosedVolumeMm3(position.array, triangles) / MM3_PER_CM3,
    triangles,
  };
}

/**
 * The volume a closed mesh encloses. Each triangle and the origin form a tetrahedron whose volume is
 * signed by which way the triangle faces; outside the mesh they cancel, so the sum is the inside.
 * `positions` holds non-indexed triangles: x, y, z of each vertex, three vertices per triangle.
 */
export function enclosedVolumeMm3(
  positions: ArrayLike<number>,
  triangles: number,
): number {
  const first = new Vector3();
  const second = new Vector3();
  const third = new Vector3();
  let parallelepipedVolume = 0;
  for (let triangle = 0; triangle < triangles; triangle++) {
    const start = triangle * COORDINATES_PER_TRIANGLE;
    first.fromArray(positions, start);
    second.fromArray(positions, start + COORDINATES_PER_VERTEX);
    third.fromArray(positions, start + 2 * COORDINATES_PER_VERTEX);
    // The scalar triple product first · (second × third).
    parallelepipedVolume += first.dot(second.cross(third));
  }
  return Math.abs(parallelepipedVolume) / TETRAHEDRA_PER_PARALLELEPIPED;
}

function unreadable() {
  return new SlicerJobError([
    slicerViolation(
      SlicerViolationCode.UNREADABLE_MODEL,
      'This file is not a readable STL or OBJ model. Export it again as STL or OBJ and try once more.',
    ),
  ]);
}
