import type { LoadedModel } from '../model/load-model';

const millimetres = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});
const cubicCentimetres = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});
const count = new Intl.NumberFormat();

/** The model's size, volume and triangle count, read from the model file. */
export function ModelInfo({ model }: { model: LoadedModel }) {
  const [x, y, z] = model.sizeMm.map((size) => millimetres.format(size));
  return (
    <p className="rounded-md bg-viewport-background px-2 py-1 font-mono text-xs text-muted-foreground">
      <span className="sr-only">Model size </span>
      {x} × {y} × {z} mm · {cubicCentimetres.format(model.volumeCm3)} cm³ ·{' '}
      {count.format(model.triangles)} triangles
    </p>
  );
}
