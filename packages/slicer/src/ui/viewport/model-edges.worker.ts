/**
 * Finds a model's sharp edges off the main thread: for a model of a few hundred thousand triangles
 * this takes most of a second, which would freeze the page.
 *
 *   main thread ── { positions, thresholdDegrees } ──▶ worker
 *   main thread ◀── edge positions (transferred) ──── worker
 */
import { BufferGeometry, EdgesGeometry, Float32BufferAttribute } from 'three';

const COORDINATES_PER_POINT = 3;

export interface ModelEdgesRequest {
  /** Non-indexed triangle positions, three points per triangle. */
  positions: Float32Array;
  thresholdDegrees: number;
}

self.onmessage = ({ data }: MessageEvent<ModelEdgesRequest>) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(data.positions, COORDINATES_PER_POINT),
  );
  const edges = new EdgesGeometry(geometry, data.thresholdDegrees);
  const attribute = edges.getAttribute('position');
  const points = Float32Array.from(attribute.array);
  self.postMessage(points, { transfer: [points.buffer] });
};
