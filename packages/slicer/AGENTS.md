# Agent Instructions: `packages/slicer/`

`@armada/slicer`: the one way either client turns a model, or G-code it already has, into a
`SliceResult` (G-code, toolpaths, a summary and violations), and the slicer views both apps share
(`./ui`). The root `AGENTS.md` and `packages/slicer-engine/AGENTS.md` still apply in full.

## Layout

| Path                            | Owns                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                  | The public API. Import only from here, `./react`, `./ui` or (temporarily) `./temp`                                                                                                                                                                                                                                                                 |
| `src/slicing/jobs.ts`           | `sliceModel()` and `parseGcode()`, the two entry points                                                                                                                                                                                                                                                                                            |
| `src/slicing/run-in-worker.ts`  | One fresh module worker per job, the memory budget, abort                                                                                                                                                                                                                                                                                          |
| `src/slicing/worker/`           | `job-worker.ts` (the worker), `run-job.ts` (the job itself, runnable in Node), `protocol.ts`, `cura-cli.ts`                                                                                                                                                                                                                                        |
| `src/slicing/gcode/`            | The G-code parser, toolpath builder and per-slicer dialects                                                                                                                                                                                                                                                                                        |
| `src/slicing/mesh.ts`, `stl.ts` | A model's format (STL or OBJ, by content) and bounds, for placing it on the bed                                                                                                                                                                                                                                                                    |
| `src/slicing/read-file.ts`      | File reads that also work over `file://`                                                                                                                                                                                                                                                                                                           |
| `src/validation/violations.ts`  | `SlicerJobError` and the plain-language message for each `SlicerViolationCode`                                                                                                                                                                                                                                                                     |
| `src/features/react.tsx`        | `SlicerFeatureProvider`, `SlicerFeatureGate`, `useSlicerFeature` (`./react`)                                                                                                                                                                                                                                                                       |
| `src/ui/`                       | The shared slicer views (`./ui`): `model/` reads a model for display, `viewport/` the three.js 3D view and its toolbar, `shell/` the page frame, printer picker, the Model › Layers › Review pipeline (`pipeline.ts`, `use-slicer-pipeline.ts`) and the pages' shared parts, `layers/` the G-code layer view: its sliders, print summary and state |
| `src/temp/`                     | TEMPORARY actions for both apps' dev page. Delete with `packages/ui-kit/src/temp/`                                                                                                                                                                                                                                                                 |
| `src/gen/`                      | Generated from `buf.gen.slicer_ts.yaml`. Gitignored, never edited                                                                                                                                                                                                                                                                                  |
| `scripts/generate-test-gcode.*` | Writes the G-code test prints in `packages/sample-prints/test/`                                                                                                                                                                                                                                                                                    |

## Rules

- **Only `src/slicing/worker/cura-cli.ts` knows the engine's command line**: its arguments, callbacks
  and file system. Everything else talks in settings and bytes.
- **Every job runs in its own worker with its own engine**, terminated when the job settles. Never
  keep an engine between jobs or slice on the main thread.
- **`run-job.ts` touches no DOM and no worker API**, so tests run it directly in Node.
- **Settings come from the server** (`SlicerConfigurationService.GetSliceSettings`), never built in
  the client. The client passes them straight through as `SliceSettingsInput`.
- **The parser is the only source of `SliceSummary`**, for sliced and uploaded G-code alike. The
  engine's own report is kept as `engineReport` only. A browser summary is advisory: the server
  recomputes it.
- **Budgets stop a job before it hurts the browser.** The engine's memory budget is 3.5 GiB, lower
  where the browser reports the device's memory (half of it); over it, the worker is terminated
  and the job fails with `MODEL_TOO_LARGE`. The G-code budget is `DEFAULT_SEGMENT_BUDGET` moves;
  over it, `GCODE_TOO_LARGE`. Callers may lower either, never raise them past these.
- **Failures are `SlicerJobError`s carrying `SlicerViolation`s**, each wrapping `common.v1.Violation`
  with a plain-language message saying what to do. Add a case by appending a `SlicerViolationCode`
  and its message in `violations.ts`.
- **A new slicer's G-code is a new dialect** in `src/slicing/gcode/dialects/`, registered in its
  `index.ts`. G-code from an unknown slicer still parses, by geometry, as `EXTRUSION_UNKNOWN`.
- **Models are STL or OBJ, and the engine reads both itself.** Never convert between them here; a
  new format is supported only when the engine loads it, named by its extension in `cura-cli.ts`.
- **React and three stay in `./react` and `./ui`**, so the worker bundle never pulls them in.
- **`./ui` holds no routing and never reaches the server itself.** Pages pass in files, and the
  function that lists printer types (`usePrinterTypes`), so web and desktop keep their own
  transport. A widget with nothing slicer-specific belongs in `packages/ui-kit`.
- **The 3D view draws only theme colours**, read from the viewport tokens by `theme-colours.ts`,
  never a literal colour: `check_ui_theme.py` scans this package.
- **The scene uses printer axes**: millimetres, Z up, origin at the bed centre, where the engine
  centres a model's footprint. It draws on demand, never in a constant loop.
- **Both apps' stylesheets `@source` this package**, so Tailwind sees the classes in `src/ui`.
- **Both apps need `worker: { format: 'es' }`** in `vite.config.ts`: the job worker is a module.

## Building on this

- **A new view or panel** goes in `src/ui/` and fills a `SlicerShell` slot; a 3D overlay adds to
  `SlicerScene` in `src/ui/viewport/scene.ts`.
- **Both slicer pages run on `useSlicerPipeline()`**: one open file, routed by extension (G-code
  to Layers, models to Model), and one progression button in the right panel. What that button
  does in each state is `nextStep()` in `shell/pipeline.ts`; a print that no longer matches its
  model turns Review and Submit back into Slice. Change the rules there, never in a page. The
  right panel (`SubmissionPanel`) gains sections at each stage; in Review the pages pass
  `leftCollapsed` and `rightExpanded` to `SlicerShell` for a half-and-half split.
- **A 3D or layer view** reads `SliceResult.toolpaths`: typed arrays laid out as `types.ts` documents,
  with one `ToolpathFeature` per segment. Draw from them directly; never convert them to objects.
  Toolpaths never cross IPC or the network.
- **The layer view never rebuilds geometry while scrubbing.** `toolpath-layer.ts` builds one
  geometry per line type once; the sliders only change draw counts and a clipping plane. Figures
  the server also needs (filament per line type and per extruder) go in `SliceSummary`; figures
  only the view needs (each segment's extruder, each layer's seconds) go in `Toolpaths`.
- **Line-type and extruder colours are `--line-*` and `--extruder-*` tokens**, listed once in
  `ui/layers/line-types.ts`. A new `ToolpathFeature` needs a row there and a token in
  `packages/ui-kit/src/theme/fixed.css`.
- **Progress** comes from `onProgress` (0 to 1, plus the engine's memory). Abort with `signal`.
- **Validation rules** are Python domain logic. They read the `SliceSummary`, never toolpaths, and
  return `print_preparation.validation.v1.PrintViolation`s. Never add a rule here.
- **A component that only some users may see** declares its `SlicerFeature` through
  `SlicerFeatureGate`; the app decides which features are on with `SlicerFeatureProvider`.
- **In the web app the slicer runs under a Content Security Policy.** Read _Content Security
  Policy_ in `apps/web/AGENTS.md` before changing how the engine or its worker is loaded.

## The test prints

The prints `generate-test-gcode.ts` lists in `PRINTS` (`benchy-mk4s`, `voron-cube`, `extruder-idler`
in `packages/sample-prints/test/`) each hold a model, its G-code and `expected-summary.json`: what
the parser reads from that G-code. G-code never ships in an app; it is for tests only.

- **Regenerate them after changing the engine, the slice profile or the parser**, with the dev
  stack up: `pnpm --dir packages/slicer generate:test-gcode`. Review the summaries' diff before
  committing.
- **The engine is not byte-for-byte deterministic**: two runs differ in the last digit of some
  extrusion values. Compare a fresh slice within tolerances; compare the committed G-code's parse
  exactly.

## Commands

| Task                      | Command                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| Generate the code         | `python scripts/generate_proto.py buf.gen.slicer_ts.yaml --node-modules packages/slicer/node_modules` |
| Tests                     | `pnpm --dir packages/slicer test`                                                                     |
| Types, lint               | `pnpm --dir packages/slicer typecheck`, `pnpm --dir packages/slicer lint`                             |
| Regenerate the test print | `pnpm --dir packages/slicer generate:test-gcode` (dev stack up)                                       |

Picture: `docs/slicer-engine.html`.
