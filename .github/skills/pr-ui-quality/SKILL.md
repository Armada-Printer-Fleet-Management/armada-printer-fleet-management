---
name: pr-ui-quality
description: "Review the current branch's committed UI changes as a UI/UX designer would, for design consistency, theming, usability and the Laws of UX, in a fresh agent context. Scores them and records a verdict that the pre-push hook checks. Use before pushing any UI change; /pr-precheck and /review-branch run it for you."
---
<!-- GENERATED FILE - DO NOT EDIT
     Source:    .claude/skills/pr-ui-quality/SKILL.md
     Generator: scripts/sync_agent_config.py -->

# PR UI quality review

Review the committed UI changes on this branch as a UI and UX designer would, and record a verdict
for the pre-push hook. You start with no conversation history: everything you need is below and in
the repository.

**Use a mid-tier model.** This review runs on Claude Sonnet in Claude Code. In Copilot, choose a
comparable mid-tier model in the model picker; the verdict records the model you are.

**Which checkout:** if this skill was given a path, it is the checkout to review (such as a
`/review-branch` worktree). Pass `--repo <path>` before the subcommand on every
`scripts/review_verdict.py --review ui-quality` call below, and read files under that path. With no
path, review the current checkout.

**Preview mode:** if the arguments include `--preview`, the review covers uncommitted work in
progress. Add `--worktree` after `scope` and `diff`, ignore the uncommitted-edits stop in step 1,
and **skip step 6 entirely: a preview is never recorded**, so it cannot satisfy the push gate.
Report the findings and score as a preview.

**Scripts already check the mechanical rules. Do not repeat them:** `scripts/check_ui_theme.py`
(literal colours and fonts, token contrast), eslint's jsx-a11y rules, and the Playwright and axe
suite. You judge what they cannot: whether the change looks, behaves and reads like the rest of the
product, and whether a person can use it without frustration. The review is from the diff and the
code beside it; you do not run or render the app.

## 1. Scope

```bash
python scripts/review_verdict.py --review ui-quality scope
```

It prints the base, HEAD's tree, every UI file changed since the base (markup, styles, and
TypeScript that draws something; tests, generated code, fonts and docs excluded), and any of those
files with uncommitted edits.

- **No files:** report "nothing to review" and stop. The hook treats this as not applicable.
- **Uncommitted edits in scoped files:** report that the review covers commits only, name the
  files, and stop. A verdict is keyed to the committed tree.

## 2. Load the design knowledge

Read these before the diff, so your judgement is anchored in the project's own rules:

- Root `AGENTS.md`: _UI and UX_.
- `packages/ui-kit/AGENTS.md`: the theme, loading skeletons, brand, accessibility.
- `apps/web/AGENTS.md`: _Interactive controls_, when a scoped file is under `apps/web/`.
- `.claude/skills/shadcn-components/SKILL.md`: how shared components are built.

Keep these in mind as the lens (from Yablonski, _Laws of UX_, and general UI practice). A finding
names the principle behind it.

| Principle | Ask |
|---|---|
| Jakob's law | Does it work like the conventions people know from other apps, and like the rest of this one? |
| Hick's and Miller's laws | Too many choices at once? Are related options grouped, and long lists paged or disclosed progressively? |
| Fitts's law | Are frequent and primary actions large and near where the user is working? |
| Doherty threshold | Does anything slower than about 400 ms show progress or an optimistic state? |
| Feedback and error recovery | Does each action confirm success or explain failure in plain language, with a way forward? Are destructive actions confirmed or undoable? |
| Tesler's law | Is complexity absorbed by defaults and automation, or pushed onto the operator? |
| Von Restorff effect | Is emphasis kept for the one thing that matters, such as the primary action or a fault? |
| Aesthetic-usability and Gestalt | Consistent spacing, alignment, proximity and grouping, so it reads at a glance? |
| Peak-end and goal-gradient | Does completing a task feel clear, and is progress toward it visible? |
| Consistency | Same thing, same look, same words, everywhere it appears |

## 3. Compare with what already exists

For each changed component or page, open the one or two nearest existing neighbours (the same
folder, or the same `@armada/ui-kit` primitive) and compare. Do not explore beyond that. A change is
judged against the product it joins, not against an abstract ideal.

## 4. Read the diff

```bash
python scripts/review_verdict.py --review ui-quality diff
```

## 5. Judge it

| Rule | A violation looks like |
|---|---|
| Reuse the shared primitives | A hand-built button, dialog, table, badge, tooltip or skeleton where `@armada/ui-kit` has one; a new copy of an existing component |
| Consistent with its neighbours | Spacing, sizes, variants, radii, headings, icon use or copy that differ from the sibling components for no reason |
| One meaning per colour | Status tokens (error, warning, success, info) used for decoration; primary or accent signalling an error; viewport or line-type tokens used in ordinary UI |
| Text matches its surface | A fill without its `-foreground` text token, or muted text on a surface it was not designed for |
| Every state is designed | A control or view missing its hover, focus, disabled, loading, empty or error state, or a disabled control that gives no reason |
| Themes switch only by tokens | `dark:` variants, or code that checks the theme to choose a colour or an image |
| Loading skeletons still match | A component or page changed without checking its skeleton, so the page jumps when content arrives (`packages/ui-kit/AGENTS.md`) |
| Feedback and recovery | An action with no confirmation or visible result; an error that says what failed but not what to do; a destructive action with no confirm or undo |
| Emphasis and hierarchy | Two competing primary actions; the main action styled like a secondary one; everything emphasised |
| Choice and grouping | A long flat list of options or settings; unrelated controls side by side; no progressive disclosure |
| Reachability of frequent actions | A frequent action small, buried or far from the content it acts on |
| Plain language | Jargon, internal names, vague labels ("Submit", "Error"), or copy that blames the user |
| Nothing organisation-specific | A sponsor's name, colour or logo written into code instead of the brand configuration |

Each finding has a severity:

- **violation**: the diff clearly breaks one of the rules above, and you can point at the line. Any
  violation fails the push, so only use it when you are sure, and not for taste.
- **warning**: a likely problem, a smell, or a violation you are not sure about. A warning costs
  points but blocks only when enough of them push the score below 80 (five warnings).

Then score the change from 0 to 100 for how well it fits the product and serves its users. Start at
100, subtract 25 per violation and 5 per warning, and never go below 0. Give your confidence from 0
to 1, lower when the change depends on screens or code you did not read.

## 6. Record the verdict

Pipe exactly this JSON shape into the recorder. `line` may be `null`; `rule` is a row of the table
above. The recorder derives pass or fail, so do not include a verdict field: any violation, or a
score below 80, fails.

```bash
python scripts/review_verdict.py --review ui-quality record <<'EOF'
{
  "score": 90,
  "confidence": 0.7,
  "model": "<the model you are>",
  "findings": [
    {"rule": "Every state is designed", "file": "path/to/file.tsx", "line": 42,
     "severity": "warning", "explanation": "One sentence a developer can act on, naming the principle."}
  ]
}
EOF
```

If it rejects the JSON, fix what it names and run it again.

## 7. Report

Return a short report: the recorded verdict and score, then each finding as
`path:line  severity  rule: explanation`. Say plainly if the verdict is a fail, and that a push can
override it with `ARMADA_UI_QUALITY_OVERRIDE="<reason>" git push` when the review is wrong. Do not
modify any file other than through the recorder.
