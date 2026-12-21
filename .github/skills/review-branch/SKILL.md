---
name: review-branch
description: "Check out a colleague's branch in a git worktree beside the repo, reusing the main checkout's installed dependencies when lockfiles match, then summarise the change for review and run the /pr-ddd and /pr-ui-quality reviews on it. Use when reviewing someone else's branch or PR locally."
---
<!-- GENERATED FILE - DO NOT EDIT
     Source:    .claude/skills/review-branch/SKILL.md
     Generator: scripts/sync_agent_config.py -->

# Review branch

Set up a colleague's branch in an isolated worktree without disturbing the current checkout, then
help review it.

Reinstalling dependencies per worktree is the slow part, so when lockfiles are unchanged the
worktree points at the main checkout's already-installed dependencies instead of duplicating them.

## Input

`/review-branch <branch-name>`

If no branch is given, list recent remote branches (`git branch -r --sort=-committerdate | head -20`)
and ask which one.

## Steps

**1. Locate the main worktree.** The first entry of `git worktree list` is the main checkout.
Everything below resolves against it — do not assume the current directory is it, since this skill
may run from inside another worktree.

**2. Fetch the branch.**

```
git fetch origin <branch>
```

**3. Create the worktree** as a sibling of the repository, so worktree files never appear inside
the repo's own tree:

```
git worktree add "../<repo-name>-worktrees/<branch-slug>" "origin/<branch>"
```

Replace `/` and other path-unsafe characters in the branch name with `-` for the directory name.
If the worktree already exists, reuse it: `git -C <path> fetch && git -C <path> reset --hard origin/<branch>`.

**4. Decide per ecosystem whether dependencies can be shared.**

Compare each lockfile between the main checkout and the worktree:

| Ecosystem | Lockfile | Shared directory |
|---|---|---|
| Node | root `pnpm-lock.yaml` | root `node_modules`, and each workspace member's `node_modules` |
| Python | each project's `uv.lock`, such as `apps/server/uv.lock` | that project's `.venv` |

For each: link it only if the lockfile is byte-identical, the main checkout's directory exists, and
the branch changes nothing under `packages/` or `plugins/`. Linked environments resolve those
directories to the main checkout, so the branch's own changes there would go untested.
Otherwise run the real install in the worktree (`pnpm install` / `uv sync --project <project>`).

Compare with `git diff --no-index --quiet <main>/<lockfile> <worktree>/<lockfile>`, or hash both.

**5. Link when shared.** Repeat for each directory in the table; `<dir>` is its path from the
repository root.

Windows (junctions need no administrator rights):

```powershell
New-Item -ItemType Junction -Path "<worktree>\<dir>" -Target "<main>\<dir>"
```

Linux and macOS:

```bash
ln -s "<main>/<dir>" "<worktree>/<dir>"
```

Never create the link over an existing real directory — check first and skip if one is present.

**6. Report what happened**, per ecosystem: linked, or installed and why. The user needs to know
whether they are testing against shared or fresh dependencies.

**7. Summarise the change for review.**

```
git -C <worktree> diff --stat main...origin/<branch>
git -C <worktree> log --oneline main..origin/<branch>
git -C <worktree> diff main...origin/<branch>
```

Use `main...origin/<branch>` (three dots) so the diff is against the merge base rather than
whatever `main` currently points at.

Then give a short review: what the change does, anything that looks incorrect, and anything that
contradicts the conventions in `AGENTS.md`, root or nested. Point at files by path and line.

**8. Run the reviews.** Run `/pr-ddd <worktree>` and `/pr-ui-quality <worktree>` with the worktree's
path, so the change gets a second, independent architecture and design check at review time even if the author's push was
overridden. Verdicts are stored per clone, so this one is the reviewer's own, separate from the
author's. Add each verdict, score and any findings to your review. A colleague's override reason, if
they gave one, belongs in the pull request description: compare it with what the reviews found.

## Caveats to tell the user

- A linked `.venv` is shared, not copied. Installing a package inside the worktree modifies the
  main checkout's environment too. If they need to install anything, unlink first and run a real
  `uv sync --project <project>`. The same applies to `node_modules`.
- Lockfiles matching does not guarantee the branch needs nothing new — a dependency added without
  the lockfile being regenerated will appear to match. If an import fails at runtime, that is the
  likely cause; fall back to a real install.

## Cleanup

```
git worktree remove "../<repo-name>-worktrees/<branch-slug>"
git worktree prune
```

Remove every junction or symlink before removing the worktree, so the removal cannot follow a link
into the main checkout's dependencies. On Windows: `(Get-Item <path>).Delete()`. On Linux and
macOS: `rm` the link itself, never `rm -r` through it.
