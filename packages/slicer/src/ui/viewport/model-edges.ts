import type { ModelEdgesRequest } from './model-edges.worker';

/**
 * The model's sharp edges as line-segment positions, worked out in a worker of their own that ends
 * with the answer. Resolves to nothing where workers are unavailable, such as in tests, or once
 * the signal aborts; the model is then drawn without edges.
 */
export function modelEdges(
  positions: Float32Array,
  thresholdDegrees: number,
  signal: AbortSignal,
): Promise<Float32Array | undefined> {
  if (typeof Worker === 'undefined') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const worker = new Worker(
      new URL('./model-edges.worker.ts', import.meta.url),
      { type: 'module' },
    );
    const finish = (edges: Float32Array | undefined) => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
      resolve(edges);
    };
    const abort = () => finish(undefined);
    signal.addEventListener('abort', abort);
    worker.onmessage = ({ data }: MessageEvent<Float32Array>) => finish(data);
    worker.onerror = () => finish(undefined);
    // A copy, so the model's own positions stay with the page.
    const request: ModelEdgesRequest = {
      positions: positions.slice(),
      thresholdDegrees,
    };
    worker.postMessage(request, [request.positions.buffer]);
  });
}
