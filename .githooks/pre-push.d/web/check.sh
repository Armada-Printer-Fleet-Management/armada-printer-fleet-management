# ── Web app: types, lint and component tests ────────────────────────────────
if [ -f apps/web/package.json ]; then
  if [ ! -d apps/web/node_modules ]; then
    printf '  %-14s ' "web"
    red "MISSING"
    dim "    Dependencies are not installed. Run 'pnpm install' or /onboarding."
    FAILED=1
  else
    require "web: generate" buf "${PY:-python}" scripts/generate_proto.py buf.gen.web_ts.yaml \
      --node-modules apps/web/node_modules
    # The web app imports @armada/slicer, whose generated code the slicer check makes only when
    # the slicer itself changed. `--node-modules=` so require scopes this by the web app instead.
    if is_affected apps/web; then
      require "web: slicer gen" buf "${PY:-python}" scripts/generate_proto.py buf.gen.slicer_ts.yaml \
        --node-modules=packages/slicer/node_modules
    else
      skip_unchanged "web: slicer gen" apps/web
    fi
    require "web: tsc" pnpm pnpm --dir apps/web exec tsc --noEmit
    require "web: eslint" pnpm pnpm --dir apps/web exec eslint src e2e vite.config.ts playwright.config.ts --max-warnings=0
    require_exhaustive "web: vitest" pnpm pnpm --dir apps/web exec vitest run
    # Needs Chromium (playwright install chromium) and starts the web app's dev server.
    require_exhaustive "web: playwright" pnpm pnpm --dir apps/web exec playwright test
  fi
else
  NA+=("web")
fi
