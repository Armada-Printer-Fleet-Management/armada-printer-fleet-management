# Agent Instructions: `packages/ui-kit/`

The root `AGENTS.md` applies in full. This file holds the theme every frontend draws with, and the
accessibility rules checked on every push. **Read it before writing UI** in `apps/web/`,
`apps/desktop/frontend/` or here. `README.md` beside it covers building a component.

## Theme

- `src/theme/` holds the layers, imported in order by `src/styles.css`:
  - `fonts.css`: Figtree and JetBrains Mono, fixed by Armada in every theme and brand. Their
    licences are `THIRD_PARTY_LICENSE` legal documents in `organization.json`.
  - `defaults.css`: the tokens a brand may set. Each reads `--brand-<name>` first.
  - `fixed.css`: status, viewport and line-type colours. Never reads a `--brand-*` variable.
  - `tailwind.css`: the utility for each token (`bg-card`, `text-error`, `font-mono`).
- **Colours only from tokens.** No hex, `rgb()`/`hsl()`/`oklch()`, palette classes such as
  `text-slate-600`, `dark:` variants or `font-family` outside `src/theme/`. A new role is a new
  token in `defaults.css` or `fixed.css`, plus its utility in `tailwind.css`.
- Every colour is `light-dark(<Frost>, <Graphite>)`. `ThemeProvider` switches themes by setting
  `data-theme` on `<html>`; never pick a colour in code by checking the theme.
- **Names carry the pairing:** text on a fill `x` is `x-foreground`, and its hover is `x-hover`.

## Formatting

Shared formatting and its unit constants (`formatDuration`, `SECONDS_PER_MINUTE`) live once, in
`src/lib/format.ts`. It imports no React or DOM, so worker code reads it as `@armada/ui-kit/format`;
UI code imports it from the package root.

## Loading skeletons

A skeleton that no longer matches what replaces it makes the page jump when the content arrives.
**Whenever you add or change a component or page, check every skeleton associated with it in the
same change**, and check the component when you change its skeleton.

- **Find them:** search for `Skeleton` in the file, in every page that uses the component, and in
  the component's own folder. Hand-built ones count, not only those from this package.
- **Share, never copy.** Build the skeleton from the real parts, so a change reaches both: the same
  `TableCell`, the same `useTableColumns` object, the page size as `rows`. A size written twice
  drifts.
- **Count what arrives with the content.** A paging bar or heading that appears only after loading
  pushes the rest down. Keep the real one in place with `invisible` while loading.
- **Measure it in a browser.** Compare the skeleton with the loaded view at a wide and a narrow
  window: position, column widths, row height and row count. jsdom lays nothing out, so passing
  tests are not evidence.
- **Say what you found** when you hand the work over: which skeletons you checked, and any you
  could not check in a browser.

## Brand

- An installation's brand is server state, set by an admin. The server builds it into
  `GET /api/brand.css`: the 11 `--brand-*` colours of `defaults.css` as `light-dark()`, plus
  `--brand-name` and `--brand-logo-light`/`-dark`, which link `/api/brand/logo/<theme>` (SVG or
  PNG). Without a brand the stylesheet is empty, so the defaults apply.
- The web app links it render-blocking (injected by `apps/web/vite.config.ts`); the desktop gets
  it over IPC from its cache, logos embedded, and puts it in a `<style>` before the first render.
- **Never put a logo in the web app's CSS as a `data:` URL:** its Content Security Policy blocks
  them, and only on a deployed site.
- `installedBrand()` in `src/theme/brand.ts` reads the name and logos. On the web the brand never
  changes while a page is open. The desktop's can arrive from the server after the first render:
  it calls `announceBrandChange()` after replacing the stylesheet, and `useInstalledBrand()` reads
  the brand again. Draw the brand through that hook. `OrganizationLogo` draws the logo; the web
  sidebar shows the name in place of the product name.
- **Brands are not checked for contrast.** Only the default themes are guaranteed WCAG AA.

## Accessibility: WCAG AA

`python scripts/check_ui_theme.py` runs in the pre-push hook and CI. It fails on literal colours
and fonts, and on token contrast below 4.5:1 for text or 3:1 for the focus ring. `--verbose`
lists every pair.

- **Pairs follow the names:** `x-foreground` on `x` and `x-hover`; `foreground`,
  `muted-foreground`, `primary` and each status on every surface (`background`, `card`,
  `secondary`, `sidebar`); each status on its `-tint`; `ring` on every surface.
- A pair the names miss goes in `EXTRA_PAIRS` with its reason; one never drawn goes in
  `SKIPPED_PAIRS` with its reason.
- Fix a failing pair by changing the token's value. Mockup colours are a guide, not a rule.
- A literal that must stay carries `theme-check: allow <reason>` on its line.
- `/pr-ui-quality` reviews every UI change before push for what these scripts cannot see: consistency
  with neighbouring components, reuse of ui-kit primitives, every state designed, and the Laws of UX.
- **A new or changed component goes on the kitchen sink**, `packages/ui-tests/kitchen-sink/`, in
  each of its states. The Playwright suite there checks it in a real browser, in both themes:
  axe WCAG A/AA including hover and focus, only token colours drawn, nothing overflowing, a
  visible focus indicator. Read `packages/ui-tests/AGENTS.md`.
- Controls are keyboard reachable with a visible focus ring. `apps/web/AGENTS.md` has the
  interactive-control rules.
- `pnpm lint` runs eslint-plugin-jsx-a11y's recommended rules on every frontend (pre-push and CI):
  alt text, label association, ARIA roles, keyboard handlers on clickable elements. A component
  that wraps a heading or label renders `children` explicitly so the rules can see its content.
  The one option, in `eslint.config.mjs`, lets a scrollable `<pre>` take focus so a keyboard can
  scroll it.
