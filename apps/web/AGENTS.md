# Agent Instructions: `apps/web/`

The root `AGENTS.md` applies in full. These rules add web-specific conventions: interaction, and
the Content Security Policy the app runs under once deployed.

**Browser (Playwright) tests are in `e2e/*.e2e.ts`**, run with `pnpm --dir apps/web test:browser`,
signed out so no server is needed. They use the shared checks in `@armada/ui-tests`: read
`packages/ui-tests/AGENTS.md` before adding one. Vitest tests stay beside the code in `src/`.

## Interactive controls

- Make controls recognizable before interaction, including on touch devices. Do not rely on
  hover, a cursor, or color alone to communicate an action or state.
- Use native buttons for actions, links for navigation, and appropriate form controls. Give
  controls accessible names and preserve their expected keyboard behavior.
- Give enabled actions and links a pointer cursor and visible hover feedback. Use a cursor
  appropriate to the operation for other controls, such as a text cursor for text entry. Keep
  hover feedback consistent with the control's purpose and use semantic theme tokens.
- Match feedback to the actual interactive area. Do not give noninteractive content an action
  cursor or hover treatment. Associated form labels normally activate their control; preserve
  that native behavior unless the interaction explicitly requires otherwise.
- Keep keyboard focus visibly distinct, including when hover is unavailable. Do not remove the
  browser's focus indicator without providing an accessible replacement.
- Distinguish disabled controls from enabled controls, and do not show enabled hover or pointer
  feedback on disabled controls. Explain how to proceed when the reason is not apparent.
- Ensure visual cues needed to identify controls and their states meet WCAG AA contrast against
  adjacent colors. Give pointer targets sufficient size or spacing under WCAG AA.

References: [WCAG focus visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html),
[non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html),
[use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html),
[target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html),
[MDN cursors](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/cursor),
and [form labels](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/label).

## Content Security Policy

Deployed sites serve the app with a Content Security Policy, set in `infra/deploy/Caddyfile`. The
Vite dev server sends none, so code that breaks it works locally and fails only on the deploy
stack (`python scripts/compose_run.py deploy ...`) or a deployed machine.

The policy allows only the app's own origin. It blocks:

- inline `<script>` and inline event handlers (`onclick="..."`); load a file from `public/` instead
- `eval()`, `new Function()` and string timers; WebAssembly compilation is allowed, for the slicer
- scripts, styles, images, fonts and connections (`fetch`, WebSocket) from any other origin,
  including CDNs
- `data:` and `blob:` URLs for images, scripts and workers
- inline `<style>` elements and `style="..."` attributes in markup; React's `style` prop is fine
- `<base>`, forms posting to another origin, plugins (`<object>`, `<embed>`), and being framed

**When a change you are planning with a developer would need any of these, say so before
writing it:** name the directive that would block it and what fails on a deployed site. Prefer a
design that fits the policy. Loosening the policy is a design decision for plan mode, never a
side effect of another change. `/auth/*` is Keycloak's and carries its own headers; the API's
policy is separate, in the same Caddyfile.
