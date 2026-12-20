# Agent Instructions

**This file is canonical.** Project instructions go here, not anywhere else.

`AGENTS.md` is the cross-tool standard: Copilot, Cursor, Codex, Gemini CLI, Aider and others read
it directly. Claude Code does not, so the `CLAUDE.md` beside it imports this file with `@AGENTS.md`
and adds a short Claude-only section.

Skills in `.claude/skills/` are the source for the Copilot skill and prompt files in
`.github/skills/` and `.github/prompts/`, which `scripts/sync_agent_config.py` generates. Edit
the skill, never the generated file.

### Adding agent instructions for one directory

This is the standard for agent files below the root. Instructions that apply to only part of the
tree, such as one app, go in an `AGENTS.md` in that directory. `apps/desktop/AGENTS.md` is the
reference example.

1. Write `<dir>/AGENTS.md`. Keep it to what is specific to that directory; this root file still
   applies in full, so do not repeat it.
2. Run `python scripts/sync_agent_config.py`. It generates the `<dir>/CLAUDE.md` import stub
   that Claude Code needs. Never write or edit that stub by hand.
3. Commit both. CI runs the script with `--check` and fails if a stub is missing or stale.

If the directory also has a page under `docs/`, follow _Documentation_ below: the page holds the
picture, and this file holds the rules.

> **Finding why code is the way it is.** Decisions are not recorded in this repository. Every
> commit carries the ticket it was made under, so the history is the index: `git log` or
> `git blame` the code, read the commit message, take the ticket ID from its final line, and
> read that ticket in Jira with the Atlassian MCP server.
>
> Do not add decision records to the tree, and do not cite ticket IDs in code or documentation —
> the commit already holds it. If a rule below looks wrong, find the commit that introduced it
> before changing it; it was decided deliberately.

---

## Must read: `.integrity/POLICY.md`

**Read [`.integrity/POLICY.md`](.integrity/POLICY.md) before working in this repository.** This
is a university capstone project, and its use of AI assistants is governed by the course's
academic integrity rules. The policy is short and every rule in it is actionable.

The three that change what you do most often:

- **Design work starts in plan mode.** Anything shaping the system rather than implementing it
  gets a survey of options with trade-offs, and the developer chooses. If a session opens with
  significant scope and plan mode is off, turn it on. See _Plan mode_, below.
- **AI-assisted commits carry an AI Use Statement.** `/commit-message` composes it.
  The `Verified:` field is written by the developer and **never** by an agent.
- **Sessions are exported to the team's audit log.** Configured by `/onboarding`, run by
  `scripts/export_ai_audit.py`.

---

## Documentation

Three kinds of document, each with one job. **Every fact lives in exactly one of them.**

| Kind | Reader | Holds | Never holds |
| --- | --- | --- | --- |
| `docs/*.html` | Humans | Why it is built this way, and a picture of how it works: diagrams, short plain-language prose. Changes only when a design changes | Versions, command tables, field-level rules, step lists |
| `AGENTS.md` (root and per directory) | Agents | Every rule, path, command and step. Ends a section with `Picture: docs/<page>.html#<anchor>` where a diagram helps | Diagrams, or the reasoning already on a page |
| `ARCHITECTURE.md`, `data-management-choices.md` | Agents, and humans who want text | The system, layers and folder structure; data ownership and flows. Read before planning | Rules (those are `AGENTS.md`) |
| `README.md` | Humans on GitHub | The directory's front door: what it is in a line or two, the commands a person types, links to the page and to `AGENTS.md` | Rules |

- **Versions live only in manifests** (`pyproject.toml`, `package.json`, lockfiles, pinned
  scripts). No document restates one.
- **Before writing a fact, find where it already lives** and link to it instead.
- **A new page:** copy an existing page's shell (`shared/docs.css`, the `<nav>`, `shared/nav.js`),
  add it to `SECTIONS` in `docs/shared/nav.js` and as a card in `docs/index.html`, add a row to the
  Docs map below, and end it with an AI Use Statement whose `Verified` is left for the developer.
- Diagrams are inline SVG themed by the classes in `docs/shared/docs.css`. Pages open from disk,
  so nothing is fetched from a CDN.

### Docs map

Pages carry large inline SVG, so read one only when the task needs its picture.

| Page | Read it when |
| --- | --- |
| `docs/index.html` | Orienting in the repository for the first time |
| `docs/domain-architecture.html` | Adding or changing a domain, entity, service or repository |
| `docs/database-schema.html` | Adding or changing a domain, entity, table or column |
| `docs/slicer-engine.html` | Working on slicing: the engine's build pipeline, or what runs in the browser versus Python |
| `docs/printer-server.html` | Working on the printer server, its adapters, command IDs or the fleet domain's commands |
| `docs/desktop.html` | Working on `apps/desktop/`: IPC, codegen, packaging or the installer |
| `docs/desktop-logging.html` | Adding logging to desktop code, or finding a log file to debug |
| `docs/web.html` | Working on `apps/web/`: the layout, routes, sidebar or adding a page |
| `docs/authentication.html` | Working on sign-in, roles or endpoint access; finding the development stack's sign-in users |
| `docs/filament-allocation.html` | Working on how the server allocates filament |
| `docs/testing.html` | Choosing which size of server test to write; the rules are `apps/server/tests/AGENTS.md` |
| `docs/git-hygiene.html` | Explaining the branch, rebase, release or PR-stack flow to a developer |
| `docs/data-management-choices.html` | Planning across services; the text version is `data-management-choices.md` |
| `docs/mail-server.html` | Working on `infra/mail/`, the deploy stack's mail settings, or sending email from the server |
| `docs/api.html` | Looking up a server endpoint. Generated; never edit it or `docs/api/` |

**The database schema diagram is the map of the core domains.** Its regions are the domains, and
their code names (`content_asset`, `fleet`, `queue`, ...) name the packages in `core_domain`,
`packages/proto` and each app's `domains/`.

- **Keep it in sync with the code.** A change that adds, renames or removes a domain, an entity,
  a table or a column updates the diagram in the same change. Where they disagree and the code
  is the better design, the code wins and the diagram is corrected.
- **It is not all-encompassing.** It shows the core domains and their tables, not every message,
  service or helper. Do not add anything to it that is not in the schema.

---

## What this project is

Fleet management software for 3D printers, built as a university capstone project.

A monorepo delivering three applications, deployed to on-premise Linux machines:

| App         | Path            | Stack                                             |
| ----------- | --------------- | -------------------------------------------------- |
| Server      | `apps/server/`  | Python, ASGI, ConnectRPC                          |
| Web app     | `apps/web/`     | React + TypeScript + Vite                         |
| Desktop app | `apps/desktop/` | Python backend (pywebview) with a React frontend  |

The web and desktop apps are **different applications**. They talk to each other only through the
server. They share code through `packages/ui-kit` and `packages/api-client`, never by importing
each other.

**Read [`ARCHITECTURE.md`](ARCHITECTURE.md) before planning any change.** It holds the system
diagram (the application server, the printer servers, clients, printers), why each layer exists, and the folder
structure with what every directory is for.

---

## Architecture: ports and adapters

Dependencies point **inward only**. This is enforced by `import-linter` in CI — a violation is a
build failure, not a review comment.

```
L0  packages/proto/        .proto contract. No dependencies.
L1  packages/core-domain/  Pure domain logic. NO I/O, NO framework imports, NO network.
                           This is business logic that can be reused by multiple applications and layers if needed. Each core domain should be testable and isolated.
L2  packages/plugin-api/   PORTS — Protocol classes (Python) and interfaces (TS).
L3  plugins/*              ADAPTERS — implementations of those ports.
L4  apps/*                 COMPOSITION ROOTS — wire adapters to ports, expose services.
```

**Rules:**

- `core-domain` may not import from `plugin-api`, `plugins`, or `apps`.
- `plugins/*` may not import from each other or from `apps/*`.
- Only `apps/*` may construct concrete adapters. Everything else depends on the port.
- Never add a framework import to `core-domain`. If domain logic seems to need I/O, it needs a port.

### Domain-driven design

**Domains are Python only**: the server and the desktop backend. The frontends have no domain
layer. Web logic belongs on the server unless it is a performance optimisation, and UI logic
stays in components; desktop React reaches everything through the Python backend over IPC.

- **Services are the public interface.** Other code calls a domain only through its service.
- **Entities hold the rules and stay encapsulated.** Nothing outside the domain reaches into them.
- **Domains couple by ID only**, never by importing another domain's types.
- **Every entity ID is strongly typed.** Never a bare string or UUID between layers.

**Entities and their rules are shared; services and repositories belong to each app.**

```
packages/core-domain/src/core_domain/
  ddd/          generic bases: TypedId, Entity, Repository ports, Service, change(), errors
  ids/          the ID kernel, one file per entity, mirroring proto id/v1
  <domain>/     entities.py: the entity and its rules, defined once
apps/<app>/.../domains/<domain>/
  repository.py port for this app: Repository (server, saves) or ReadRepository (client, requests)
  service.py    this app's use cases, extending Service
```

A use case that changes an entity always goes through `change()`, which loads, applies the
entity's rule and saves; a refused rule raises `RuleViolation` and saves nothing. The server is
authoritative: only its `save` makes a change real, because it alone can validate every request
against current state.

**Clients differ: the desktop never saves a shared entity and never applies its rule.** Its service passes the
typed ID to a `request_<action>()` method on its repository port, the server validates and
applies the change, and the returned entity is the result. The server's refusal comes back as
`RuleViolation`. On a client the shared rules are only UI hints, such as `can_start_review()`.
This is for shared entity state and rules. If the entity is client specific then it should be
defined in the client domain.

**Proto messages are DTOs.** `proto_utils.mappers` converts each entity to and from its message,
once, for every app. DTOs need not match entities field for field: internal entity state stays
off the wire, and a caller-specific view is shaped by its handler.

**Infrastructure is not plugins.** An app's own persistence and clients, behind its domains'
repository ports, live in its `infrastructure/` and are never shared. `plugins/` holds
integrations chosen per deployment, behind `plugin-api` ports.

**Infrastructure is I/O, not domain.** Repositories are ports and stay isolated in the domain;
the domain calls the infrastructure that implements them. Infrastructure holds no domain
logic: name its classes after what they talk to and what domain it is, such as the
desktop's `ApplicationServerPrintJobs` on an `ApplicationServerClient` base. Transport helpers
(ID conversion, Connect error mapping) live in that base, since domains cannot import them.

The initial example is `print_job`: `core_domain/print_job/`, the server's `api/domains/print_job/`
and the desktop's `armada_domains/print_job/`. import-linter contracts and structure tests in
each project enforce this shape. The wire contract's rules are in `packages/proto/AGENTS.md`;
read it before changing anything under `packages/proto/`.

Picture: `docs/domain-architecture.html`.

---

## Slicer engine

Slicing uses CuraEngine compiled to WebAssembly, built in a sister repository. **Before any slicing work, read
`packages/slicer-engine/AGENTS.md`**: it holds the repository split, and what runs in the browser versus Python.
Both clients slice through `@armada/slicer`; **read `packages/slicer/AGENTS.md` before building on it.**

## Sample and test prints

Real model and G-code files live in `packages/sample-prints/`, stored in Git LFS. **Before adding or
using one, read `packages/sample-prints/AGENTS.md`**: it holds which prints ship in the apps and
which never may, and the licences a print may carry.

---

## Open core: all logic here is generic

This repository is public. Going public was a visibility toggle, not a history-scrubbing
exercise, because of one rule, and every change must keep it true:

> **Every line of logic in this repository is generic. Anything specific to a particular
> deployment — an organisation, a vendor, an environment — is configuration, not code.**

There is no company-specific implementation to hide, because there isn't one. A Microsoft Entra
deployment is `auth-oidc` pointed at Entra's endpoints. A partner's branding is `theme-default`
loading a different token file. Their user database is `identity-local`'s external adapter with a
different mapping.

### How configuration works

- Configuration lives under `config/` and is **gitignored by default**.
- Commit a `*.example.*` sibling documenting each file's shape, with placeholder values.
- Ignoring is the default so that forgetting to ignore a new config file cannot leak it.
- Anything under a `private/` directory, or named `*.private.*` / `*.local.*`, is ignored anywhere
  in the tree.

**Before writing any file, ask: would this be safe on a public GitHub repo?** If the answer is no,
it is configuration and belongs under `config/`, not in code.

If a requirement genuinely cannot be expressed as configuration, that is a design problem to raise
before writing it — not a reason to hardcode an organisation's name.

---

## Commit contract

Commits that do not match this are **rejected by `.githooks/commit-msg`**.

```
<type>(<scope>): <title>

- plain-language bullet explaining a change
- one bullet per meaningful change

AI Use Statement
  Tool:     Claude Code (<model>)
  Mode:     Local
  Output:   what the agent produced
  Data:     none
  Verified: how the developer checked it

<Ticket ID> <Jira Ticket Title>
```

- `type` is one of: `feat fix docs style refactor perf test build ci chore revert`
- Subject line: max 72 characters, imperative mood, no trailing period.
- Body bullets explain changes **to a human in simple terms** — what changed and why, not a
  restatement of the diff.
- Final line is the Jira ticket ID and title. The ID is parsed from the branch name.
- **Never emit a `Co-Authored-By:` trailer.** The hook rejects it.
- **The AI Use Statement is included only when an agent helped**, and is omitted entirely
  otherwise. Nothing enforces it — a commit written unaided should not carry one. Format and
  field meanings: `.integrity/AI-USE-STATEMENT.md`.
- **`Verified:` is written by the developer, never by an agent.**

Use `/commit-message` to generate a compliant message.

---

## Branching

These are the rules. You can be asked to carry out this plumbing directly.

| Kind           | Pattern                                                          |
| -------------- | ---------------------------------------------------------------- |
| Trunk          | `main`                                                           |
| Regular ticket | `developer/firstname.lastname/<ticket-id>-<ticket-title>`        |
| Large feature  | `feature/<feature-name>`, with developer branches merged into it |
| Release        | `release/x.y.z`, created when that version reaches production    |

**Rebase only**, both for syncing a branch and for merging a pull request. Rebase is the default
merge strategy on the remote; merge stays available for special cases, chiefly a large feature
branch whose history has become unmanageable. Never merge `main` into a branch — rebase onto it.

**Squash to one commit per PR.** A ticket is usually one PR. One that needs several becomes a PR
stack, with every PR carrying that ticket. The exception to one commit is when parts of the change
will need cherry-picking separately; keep those as their own commits.

**Finished work goes out through `/pr-precheck`.** It runs `/pr-ddd`, `/pr-ui-quality`, every pre-push check and
`/pr-split`, then builds one squashed commit per PR, pushes, and opens the PRs. Suggest a PR stack
only there, once the work is done; never reshape branches or suggest a split mid-work. A stack is a
native GitHub stacked pull request, made with the `gh stack` extension: each PR is based on the one
before, and GitHub's stack merge lands them together. Split for cohesion, not size: there is no
line limit.

**The pre-push hook blocks code changes without a passing `/pr-ddd` verdict, and UI changes without
a passing `/pr-ui-quality` verdict.** `/pr-ui-quality` judges design consistency, theming and the
Laws of UX, which the deterministic UI checks cannot. A review fails on any violation or a score
below 80, so a few warnings pass and a pile of them does not. Each verdict is keyed to the commit's
tree and stored under the git common directory by `scripts/review_verdict.py`, so the hook spends no
tokens. When a review is wrong, push once with `ARMADA_DDD_OVERRIDE="<reason>" git push` or
`ARMADA_UI_QUALITY_OVERRIDE="<reason>" git push` and put the reason in the PR description. Never set
an override on the developer's behalf.

**The pre-push hook runs only fast checks, only for projects changed since `origin/main` and
their dependents; add slow or Docker/browser/WASM gates with `require_exhaustive` (CI-only unless
`PRE_PUSH_EXHAUSTIVE=1`).**

**Every PR gets a diagram.** The PR Lens GitHub App comments one automatically. When it is not
installed or not working, `/pr-precheck` can draw one locally with the PR Lens CLI, pinned in that
skill.

**Release branches are live production.** Only minimal, low-risk changes are cherry-picked onto
them. Moving a site to a new version is a maintenance event, not a cherry-pick. Fixes land on
`main` first and are cherry-picked from there — never the reverse.

Only production versions are plain `x.y.z`; a version on staging is a release candidate,
`x.y.z-rc.N`, and replacing one uses up a candidate number, never a version. Release branches are
created by `release.yml` when a version is promoted to production, and only the version in
production is hot fixed. A hot fix is a new branch, `release/x.y.(z+1)`, cut from production's
release branch; pushing it builds the next candidate, `x.y.(z+1)-rc.N`, moves `:staging` to it, and
it reaches production through `release.yml` like any other version. Merging the fix to `main`
first also moves `:testing` to a new build, and means every later version already carries it.
Only the last five release branches are kept.

Hot fix steps:

1. Fix the bug on `main` with an ordinary pull request.
2. Define a clone ticket.
3. Cut the next patch version from production's branch and cherry-pick the fix:

   ```bash
   git fetch
   git switch -c release/1.0.1 origin/release/1.0.0
   git cherry-pick -x <commit-hash>
   git commit --amend          # rewrite as the clone commit message below
   git push -u origin release/1.0.1
   ```

4. Test `1.0.1-rc.1` on staging, then promote it with `release.yml`. Another change means fixing
   `main` and cherry-picking again onto the same branch (`rc.2`). An abandoned hot fix deletes the
   branch.
5. Whatever was on staging before was built without the fix: promote a new version from testing
   and test it on staging again.

A hot fix gets a **clone ticket**, which cherry-picks the original commit and records anything
that went wrong during the pick, such as conflicts. Keep the original subject and bullets intact:

```
<Original Commit Message>

Cherry-picked from <commit-hash>

<Clone Ticket ID> <Clone Title>
```

Never `git push --force` a shared branch. Use `--force-with-lease`, and only on your own branch.

This guide describes what to do most of the time. Departing from it is sometimes correct — say why
in the pull request when you do.

Picture: `docs/git-hygiene.html`.

---

## Code standards

**Python** — strict typing is mandatory and enforced in CI.

- `pyright --strict` must pass. No `# type: ignore` without a comment explaining why.
- No bare `Any`. No untyped function signatures.
- `ruff` for lint and format.
- Runtime validation at boundaries with pydantic; internal domain types are plain dataclasses.

**TypeScript** — `strict: true`, plus `noUncheckedIndexedAccess`.

- No `any`. Use `unknown` and narrow.
- No non-null assertions (`!`) without a comment justifying it.

**Generated code** (`**/gen/` and `**/*_gen/`, such as the shared Python `proto_utils/gen/`) is never hand-edited and never committed. Regenerate with
`scripts/generate_proto.py` (see _Toolchain_). Each template sets `clean: true`, so every run deletes
its output folders first: stale files cannot linger, and anything else put there is lost.

### Naming

**Getters and setters are named `x()` / `set_x()`, in the file's own casing** — never
`get_x()`. Python: `version()` / `set_version()` (snake_case). TypeScript: `version()` /
`setVersion()` (camelCase). This applies to IPC methods bridged between processes as much as to
ordinary class methods — the bridged name is what callers actually see, so it follows the same
rule as any other getter.

### Comments

**Write a comment only when the code cannot explain itself.** Clear names, small functions and
obvious structure are the first tool; a comment is what is left over when those are not enough.

When one is needed:

- Keep it **brief, in plain English**. A sentence, not a paragraph.
- Explain **why**, not what. If a comment restates the line below it, delete it.
- Describe **what the code does now**. No cross-reference tags, no notes about planned work, no
  claims about systems that do not exist yet — those go stale silently and then mislead.
- Comments worth keeping usually record something surprising: a non-obvious constraint, a
  deliberate omission, or a trap the next reader would otherwise fall into.

Explanations of decisions belong in the commit message and its ticket, not in code.

### UI and UX

**Ground every UI and UX decision in the Laws of UX and positive psychological principles**, so
the application keeps people productive and minimises frustration. When proposing or building UI,
name the principle behind each choice so the developer can weigh it [1], [2]. The ones that apply
most here:

- **Jakob's law:** follow conventions users already know from other desktop and web apps.
- **Hick's law and Miller's law:** keep choices few and grouped. Prefer short navigation and
  progressive disclosure over long menus.
- **Fitts's law:** frequent and primary actions get large targets close to where the user works.
- **Doherty threshold:** respond within about 400 ms. Show progress or an optimistic state for
  anything slower.
- **Feedback and error recovery:** every action visibly confirms success or explains failure in
  plain language, with a way forward. Destructive actions are confirmed or undoable.
- **Tesler's law:** some complexity cannot be removed, only moved. Absorb it in the system, with
  sensible defaults and automation, rather than pushing it onto the operator.
- **Von Restorff effect:** the item that differs is the one remembered. Save visual emphasis for
  the one thing that matters on screen, such as the primary action or a fault.
- **Aesthetic-usability and the Gestalt principles:** consistent spacing, alignment and grouping
  make an interface feel easier and get it used more forgivingly.
- **Peak-end rule and goal-gradient effect:** make task completion feel clear and rewarding, and
  show progress toward it.
- **Accessibility is not optional:** keyboard reachable, visible focus, WCAG AA contrast.

Colours come from the theme's semantic tokens, never literal values: each deployment swaps the
theme, so a hardcoded colour breaks someone else's brand. **Before writing UI, read
`packages/ui-kit/AGENTS.md`**: the theme's tokens, the WCAG checks every push runs, and the check
that a component's loading skeletons still match it, due on every UI change.

---

## Toolchain

| Task                          | Command                                                               |
| ----------------------------- | ---------------------------------------------------------------------- |
| Python deps (per project; there is no root one) | `uv sync --project <project>` |
| JS deps                       | `pnpm install`                                                        |
| Python types                  | `uv run --directory <project> pyright` |
| TS types                      | `pnpm typecheck`                                                      |
| TS lint                       | `pnpm lint`                                                           |
| TS formatting check           | `pnpm format:check`                                                   |
| Python tests                  | `uv run --directory <project> pytest` |
| JS tests                      | `pnpm -r test`                                                        |
| Layer contracts               | `uv run --directory <project> lint-imports` |
| Sync agent config             | `python scripts/sync_agent_config.py`                                 |
| Export AI audit log           | `python scripts/export_ai_audit.py`                                   |
| Push finished work as PRs     | `/pr-precheck` (runs `/pr-ddd`, `/pr-ui-quality`, the pre-push checks and `/pr-split`) |
| Every pre-push check, locally | `PRE_PUSH_ALL=1 PRE_PUSH_EXHAUSTIVE=1 bash .githooks/pre-push` (needs Docker running) |
| DDD verdict for this commit   | `python scripts/review_verdict.py check` (also `scope`, `diff`, `show`) |
| UI quality verdict, this commit | `python scripts/review_verdict.py --review ui-quality check` (same commands) |
| UI theme meets WCAG standards | `python scripts/check_ui_theme.py` (`--verbose` lists every pair)      |
| Repository script tests       | `python -m unittest discover -s scripts/tests` (standard library only) |
| Fetch the slicer engine        | `python scripts/fetch_slicer_engine.py` (`--check` offline; `--require-attestation` in CI) |
| Fetch the sample prints (Git LFS) | `git lfs pull`                                                     |
| Sample prints ship boundary    | `pnpm --dir packages/sample-prints test`                             |
| Slicer engine smoke test       | `pnpm --dir packages/slicer-engine test`                             |
| Generate slicer TS proto       | `python scripts/generate_proto.py buf.gen.slicer_ts.yaml --node-modules packages/slicer/node_modules` |
| Slicer tests                   | `pnpm --dir packages/slicer test`                                    |
| UI kit tests                   | `pnpm --dir packages/ui-kit test`                                    |
| Web tests                      | `pnpm --dir apps/web exec vitest run`                                |
| Browser (Playwright) tests     | `pnpm --dir packages/ui-tests test:browser` (ui-kit), `pnpm --dir apps/web test:browser` (web); once per machine: `pnpm --dir packages/ui-tests exec playwright install chromium` |
| Regenerate the test G-code     | `pnpm --dir packages/slicer generate:test-gcode` (dev stack up)      |
| Read a decision               | Atlassian MCP server, configured in `.mcp.json`                       |
| Desktop Python deps           | `uv sync --project apps/desktop/backend`                              |
| Desktop JS deps                | `pnpm install` (in `root`)                          |
| Desktop backend tests          | `uv run --directory apps/desktop/backend pytest`                     |
| Desktop frontend tests         | `pnpm --dir apps/desktop/frontend exec vitest run`                   |
| Generate proto code            | `python scripts/generate_proto.py <template> [--node-modules <dir>]` |
| Generate all proto code        | `python scripts/generate_proto.py --all` (each template in its own environment; skips a TS app without `node_modules`) |
| Generate Python proto (shared) | `uv run --project packages/proto/utils python scripts/generate_proto.py buf.gen.python.yaml` |
| Generate server API docs data  | `uv run --project apps/server python scripts/generate_proto.py buf.gen.server.yaml` |
| Generate desktop TS proto      | `python scripts/generate_proto.py buf.gen.desktop_ts.yaml --node-modules apps/desktop/frontend/node_modules` |
| Run desktop app (build mode)   | `python apps/desktop/dev_run.py`                                     |
| Run desktop app (hot reload)   | `python apps/desktop/dev_run.py --dev`                               |
| Server Python deps             | `uv sync --project apps/server`                                      |
| Server tests                   | `uv run --directory apps/server pytest` (integration tests need Docker running; they start and stop their own stack) |
| Server unit tests              | `uv run --directory apps/server pytest tests/unit` (no Docker; the only server suite the pre-push hook runs by default) |
| Server integration tests       | `uv run --directory apps/server pytest tests/integration` (Docker running) |
| Server e2e smoke tests         | `uv run --directory apps/server pytest e2e` (set `E2E_*`; see `apps/server/e2e/README.md`) |
| Run dev stack (Docker, live reload) | `python scripts/compose_run.py dev` (server, web, Postgres, Garage, Keycloak) |
| Stop dev stack                 | `python scripts/compose_run.py dev down`                             |
| Run deploy stack locally       | `python scripts/compose_run.py deploy --domain :80 --admin-email <email>` (builds the deploy images first) |
| Stop deploy stack              | `python scripts/compose_run.py deploy down` (never add `-v`)         |
| Build a deploy image           | `docker build -f apps/<server|web>/deploy.Dockerfile -t armada-<server|web> .` |
| Build the mail image           | `docker build -f infra/mail/Dockerfile -t armada-mail .`             |
| Mail server tests              | `bash infra/mail/test/run.sh` (Docker running; about five minutes)  |
| Run server natively            | `python apps/server/dev_run.py`                                      |
| Run server natively (hot reload) | `python apps/server/dev_run.py --dev`                              |
| Migrate the dev database       | `docker compose -f infra/dev/compose.yaml --env-file config/compose.dev.env run --rm --build migrate` (the dev stack also runs it on start) |
| Migrate natively               | `uv run --directory apps/server alembic upgrade head` (set `DB_*`; see `apps/server/README.md`) |
| Seed the dev database natively | `uv run --directory apps/server python dev_seed.py` (set `DB_*`)     |
| Send a test email (dev stack)  | `docker compose -f infra/dev/compose.yaml --env-file config/compose.dev.env exec server uv run python send_test_email.py <user id>` (arrives in Mailpit, http://localhost:8025) |
| New migration                  | `uv run --directory apps/server alembic revision --rev-id <next number> -m "<change>"` |
| Regenerate API docs (`docs/api/`) | `uv run --project apps/server python apps/server/export_openapi.py` (pre-commit runs it; never hand-edit `docs/api/`) |
| Build desktop app (Windows)    | `python apps/desktop/build_run.py`                                   |
| Build desktop installer        | `python apps/desktop/installer_run.py [--skip-build] [--smoke-test] [--dev-tools]` |
| Install NSIS (Windows)         | `python scripts/install_nsis.py`                                     |
| Run CI job locally             | `act -W .github/workflows/<file>.yml -j <job>` (Windows job: add `-P windows-latest=-self-hosted`) |
| Lint deployment scripts        | `shellcheck infra/deploy/armada infra/deploy/*.sh infra/mail/rootfs/usr/local/bin/* infra/mail/test/*.sh` |
| Assemble a release's files     | `bash infra/deploy/release.sh <preview\|release> <version> <owner/repo> <image owner> <dir>` |

Shared frontend styling dependencies:

- `tailwindcss` and `@tailwindcss/vite` are required in the web and desktop frontends so Vite can
  process Tailwind's utility classes and the styling pipeline stays consistent across both apps.
- `clsx` and `tailwind-merge` are required in `packages/ui-kit` so shared components can build
  composable class names and resolve conflicting Tailwind utilities without custom merge logic.
- `@tanstack/react-query` is required in `apps/web` for server data: paged loading, background
  refresh and retry, and refreshing a list from another component. The desktop frontend reaches
  data over IPC and does not use it.

Full environment setup is `/onboarding`.

> **If you change what a fresh clone needs, update `/onboarding` in the same change.**
>
> That skill is the only description of how to stand this project up, and a new engineer's first
> hour depends on it being true. It goes stale silently — nothing fails when it drifts, right up
> until someone joins and cannot start.
>
> Triggers: adding a dependency or a required CLI tool, adding or renaming a config file or
> environment variable, adding a backing service, changing a build or codegen step, changing how
> an app is started, or changing the test commands.
>
> The same applies to the commands in the table above and to `/review-branch` if the dependency
> layout changes.

---

## Shared organization identity: `packages/organization-info/organization.json`

The title, description, legal documents and source repository live in exactly one place:
`packages/organization-info/organization.json`, typed by `OrganizationInfo` in
`packages/proto/organization/v1/organization_info.proto`. **Never hardcode them** in an application —
window and page titles, headings and executable names all read it.

- **Python:** `organization_info.read(OrganizationInfo())` (a local path dependency; the caller
  passes its own generated message).
- **TypeScript:** `read(OrganizationInfoSchema)` from `@organization-info/organization-info`, an
  alias set in the app's `vite.config.ts` and `tsconfig.json`.

Add a field only if every application needs it; anything specific to one deployment is
configuration under `config/`. Each app's own `application_info` is the app-specific superset of
this base information.

`uv` installs path dependencies as built copies, so `packages/organization-info/pyproject.toml`
lists `organization.json` in `cache-keys`. Keep that when editing the file.

**Legal documents** such as `LICENSE` are pinned in `legalDocuments` by `effectiveDate` and
`sha256`: changing one's text means bumping both in the same change, or every build refuses
(`scripts/check_legal_documents.py` prints the new hash).

---

## Desktop packaging

The Windows executable is built with `python apps/desktop/build_run.py`. New assets, dynamic
imports and packages that PyInstaller cannot see are linked in `apps/desktop/backend/desktop_backend.spec`.
Read runtime paths through `armada_runtime.environment.Environment`, never `sys.frozen`. Tests do not
catch a missing bundle entry, so run the build after changing backend dependencies or runtime-read files.

The installer is built with `python apps/desktop/installer_run.py`, which wraps that bundle using
NSIS and `apps/desktop/installer/installer.nsi`. The script holds no names: `installer_run.py`
passes them in from `organization.json` and the backend's version. It copies the whole bundle, so
new files need no installer change. Its uninstaller deletes only the exe and `_internal/`, so
update it if the bundle gains another top-level entry. NSIS is pinned by version and SHA-256 in
`scripts/install_nsis.py`; change both together, and take the hash from a source independent of
your own download.

---

## Plan mode and design decisions

**Larger design decisions are made in plan mode, through a questionnaire survey of the
options.** That covers architecture, a new dependency, a data model, a public interface, and
any cross-cutting refactor — anything that shapes the system rather than implementing it.

The shape of it:

1. Enumerate the realistic options. Two or three, not a survey of everything possible.
2. Give the trade-offs of each, including what each one costs.
3. **Ask the developer to choose, explicitly.** Do not infer a preference and proceed.
4. Build the chosen one. Record the decision in the ticket the work is committed under.

**A fresh session with significant scope starts in plan mode.** If the developer has not
enabled it, enable it rather than starting to implement. Judge by the work, not the wording of
the request: "add OAuth" is a design decision, "fix this typo" is not. When genuinely unsure,
plan mode costs one round trip and implementing the wrong design costs a session.

When planning, read `ARCHITECTURE.md` for the system and folder structure. `./data-management-choices.md` can be referenced for a high-level understanding of our system
design and how data is transferred throughout it. This file is subject to change and must be
checked for updates if reference is made to the system architecture.  

This exists because the developer must own the design and engineering decisions — see rule 4 of
`.integrity/POLICY.md`. It is not a limit on what you may build.

---

## Academic integrity

Full policy: **[`.integrity/POLICY.md`](.integrity/POLICY.md)** — required reading. The
statement format is `.integrity/AI-USE-STATEMENT.md`. In summary:

- **Disclose.** Any commit an agent helped produce carries an AI Use Statement naming the tool,
  model and mode. `README.md` and any substantial design document carry one too.
  Use `/commit-message`, which composes it.
- **Never write the `Verified:` field.** It is the developer's own account of how they checked
  the work. Ask, wait, and say the statement is not ready if they have not answered.
- **Do not add `Co-Authored-By` trailers.** The `commit-msg` hook rejects them. Disclosure of
  use is the statement; authorship stays with the human who is accountable.
- **Never paste sponsor or personal data into a prompt.** Describe the shape of data, not its
  contents. We use consumer tooling — assume prompts leave the building permanently.
- **A commit message is published.** Generalise sponsor, vendor and personal names in it. The
  audit log holds the full record; the public repository does not need it.
- **Third-party library source lives outside this repository.** Forks, open and closed source
  alike, belong in sibling directories and are never copied into this tree. Some are
  confidential — confirm with the developer before reading any of it.
- **Verify before you hand it over.** Check claims about libraries against their own
  documentation, and check that cited sources exist and say what you claimed.

---

## Working agreements for agents

- **Do not add a dependency** without stating what it is for, why the standard library or an
  existing dependency cannot do it, a link to its repository, and its maintenance signals.
  `connectrpc` is pinned to `>=0.12.1,<0.13` deliberately. Do not upgrade it.
- **Build exactly what was asked.** Adjacent ideas go in a follow-ups list, not into the code.
- **The developer chooses the tests.** For each main feature change, ask through interactive
  checklists before writing tests: first the areas to test, then the specific cases within each
  area, then the additional automated tests the developer specifies themselves (not manual
  checks). Write only what they chose.
  See _The developer chooses the tests_ in `.integrity/POLICY.md`.
- **Never guess file paths.** Search first, then read.
- Update `HANDOFF.md` (gitignored, dev-local) before ending a working session: current phase,
  what is stubbed, next actions, open questions.
- Stubs must carry a header comment naming what they are and what filling them in requires.
  A stub with no explanation is worse than no stub.

---

## References

[1] J. Yablonski, _Laws of UX: Using Psychology to Design Better Products & Services_, 2nd ed.
Sebastopol, CA: O'Reilly Media, 2024.

[2] J. Yablonski, "Laws of UX." [Online]. Available: <https://lawsofux.com/>
