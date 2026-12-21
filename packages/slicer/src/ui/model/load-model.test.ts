// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Box3 } from 'three';
import { describe, expect, test } from 'vitest';

import { SlicerViolationCode } from '../../gen/print_preparation/validation/v1/violation_pb';
import { SlicerJobError } from '../../validation/violations';
import { enclosedVolumeMm3, type LoadedModel, loadModel } from './load-model';

const SAMPLE_PRINTS = new URL('../../../../sample-prints/', import.meta.url);
const BENCHY = new URL('bundled/benchy-armada/3DBenchy.stl', SAMPLE_PRINTS);
const BRIDGE = new URL('test/bridge-obj/bridge.obj', SAMPLE_PRINTS);

const BENCHY_SIZE_MM = [60, 31, 48] as const;
const BENCHY_TRIANGLES = 225_706;
const BENCHY_VOLUME_CM3 = 15.6;
const VOLUME_TOLERANCE_CM3 = 0.1;
const BRIDGE_SIZE_MM = [50, 10, 8] as const;
const BRIDGE_TRIANGLES = 28;

const CUBE_SIDE_MM = 10;
// Moves the test cube off the origin, so the volume sum has to cancel the outside tetrahedra.
const CUBE_OFFSET_MM = 5;
// Whole millimetres: the sample models' nominal sizes.
const NEAREST_MM = 0;

/** Corners as [x, y, z] in cube units, three per triangle, wound to face outwards. */
const CUBE_TRIANGLES = [
  // Bottom and top.
  [0, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 0],
  [1, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
  // Front and back.
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 0],
  [0, 1, 1],
  [1, 1, 1],
  [0, 1, 0],
  [1, 1, 1],
  [1, 1, 0],
  // Left and right.
  [0, 0, 0],
  [0, 0, 1],
  [0, 1, 1],
  [0, 0, 0],
  [0, 1, 1],
  [0, 1, 0],
  [1, 0, 0],
  [1, 1, 0],
  [1, 1, 1],
  [1, 0, 0],
  [1, 1, 1],
  [1, 0, 1],
] as const;
const CORNERS_PER_TRIANGLE = 3;
const CUBE_TRIANGLE_COUNT = CUBE_TRIANGLES.length / CORNERS_PER_TRIANGLE;

function cubePositions(corners: readonly (readonly number[])[]) {
  return Float32Array.from(
    corners.flatMap((corner) =>
      corner.map((unit) => unit * CUBE_SIDE_MM + CUBE_OFFSET_MM),
    ),
  );
}

function bounds(model: LoadedModel) {
  model.geometry.computeBoundingBox();
  return model.geometry.boundingBox ?? new Box3();
}

function expectSize(model: LoadedModel, expected: readonly number[]) {
  model.sizeMm.forEach((size, axis) => {
    expect(size).toBeCloseTo(expected[axis] ?? Number.NaN, NEAREST_MM);
  });
}

function expectPlacedOnBed(model: LoadedModel) {
  const box = bounds(model);
  expect(box.min.z).toBeCloseTo(0);
  expect((box.min.x + box.max.x) / 2).toBeCloseTo(0);
  expect((box.min.y + box.max.y) / 2).toBeCloseTo(0);
}

async function unreadableCode(bytes: Uint8Array) {
  const error: unknown = await loadModel(bytes).catch(
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(SlicerJobError);
  return error instanceof SlicerJobError
    ? error.violations[0]?.code
    : undefined;
}

describe('loadModel', () => {
  test('reads a binary STL whose header starts with "solid", and places it on the bed', async () => {
    const model = await loadModel(new Uint8Array(readFileSync(BENCHY)));

    expect(model.format).toBe('stl');
    expect(model.triangles).toBe(BENCHY_TRIANGLES);
    expectSize(model, BENCHY_SIZE_MM);
    expect(Math.abs(model.volumeCm3 - BENCHY_VOLUME_CM3)).toBeLessThan(
      VOLUME_TOLERANCE_CM3,
    );
    expectPlacedOnBed(model);
  });

  test('reads an OBJ into one mesh and places it on the bed', async () => {
    const model = await loadModel(new Uint8Array(readFileSync(BRIDGE)));

    expect(model.format).toBe('obj');
    expect(model.triangles).toBe(BRIDGE_TRIANGLES);
    expectSize(model, BRIDGE_SIZE_MM);
    expectPlacedOnBed(model);
  });

  test.each([
    ['empty bytes', new Uint8Array()],
    ['text named as an STL', new TextEncoder().encode('this is not a mesh')],
  ])('refuses %s as an unreadable model', async (_name, bytes) => {
    expect(await unreadableCode(bytes)).toBe(
      SlicerViolationCode.UNREADABLE_MODEL,
    );
  });
});

describe('enclosedVolumeMm3', () => {
  const cubeVolume = CUBE_SIDE_MM ** 3;

  test('measures a cube away from the origin', () => {
    expect(
      enclosedVolumeMm3(cubePositions(CUBE_TRIANGLES), CUBE_TRIANGLE_COUNT),
    ).toBeCloseTo(cubeVolume);
  });

  test('is positive when every face is wound inwards', () => {
    const flipped = [];
    for (
      let start = 0;
      start < CUBE_TRIANGLES.length;
      start += CORNERS_PER_TRIANGLE
    ) {
      const [first, second, third] = CUBE_TRIANGLES.slice(
        start,
        start + CORNERS_PER_TRIANGLE,
      );
      if (first && second && third) flipped.push(first, third, second);
    }
    expect(
      enclosedVolumeMm3(cubePositions(flipped), CUBE_TRIANGLE_COUNT),
    ).toBeCloseTo(cubeVolume);
  });
});
