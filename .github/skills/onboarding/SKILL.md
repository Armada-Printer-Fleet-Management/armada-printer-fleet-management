---
name: onboarding
description: "Set up a developer environment for this repository \u2014 install toolchain, wire git hooks, install dependencies, prepare config, run tests, start the app, and open the documentation. Use on a fresh clone, or when an environment is broken and needs re-establishing."
---
<!-- GENERATED FILE - DO NOT EDIT
     Source:    .claude/skills/onboarding/SKILL.md
     Generator: scripts/sync_agent_config.py -->

# Onboarding

Take a fresh clone to a working development environment, and leave the developer looking at the
running app and the documentation.

Run the steps in order. A step whose target does not exist in the repository is **not applicable** —
report it and move on. A step whose target exists but fails is a **failure** — stop, explain, and do
not press on, because later steps will fail confusingly.

**If something looks out of date with what this skill currently expects** — an old file shape, a
script that doesn't match the described layout, a config option this skill no longer mentions —
say so and ask whether the developer is on an older branch or checkout, before changing or
overwriting anything. Don't silently "fix" it into the current shape and don't silently proceed as
if it matched.

Report a summary at the end: what was installed, what ran, what was skipped and why.

## 1. Check prerequisites

Report the version of each, and stop with installation guidance if one is missing:

| Tool | Check |
|---|---|
| Git | `git --version` |
| Git LFS | `git lfs version` (bundled with Git for Windows; otherwise apt `git-lfs`, brew `git-lfs`) |
| Node | `node --version` (22.22 or newer) |
| Python | `python --version` (3.13; newer versions are not supported until every dependency ships wheels for them) |
| Docker | `docker --version` |

**Bruno is optional.** It's the desktop app used to exercise the server's API by hand from
`bruno/` — not every developer needs it. Check whether it's installed (e.g. `bruno --version` if
it's on PATH, or whether the desktop app is present) and report the result, but don't stop
onboarding if it's missing. Point them at <https://www.usebruno.com/downloads> if they want it
later; the collections are set up for them regardless in step 6e.

## 2. Install the toolchain

Check each before installing — never reinstall something already present.

| Tool | Purpose | Windows | Linux / macOS |
|---|---|---|---|
| `uv` | Python packages and virtualenv | `winget install astral-sh.uv` | `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| `pnpm` | Node packages | `npx get-pnpm` | `npx get-pnpm` |
| `buf` | Protobuf codegen and linting | `winget install bufbuild.buf` | `curl -sSL https://github.com/bufbuild/buf/releases/latest/download/buf-$(uname -s)-$(uname -m) -o /usr/local/bin/buf && chmod +x /usr/local/bin/buf` |
| `protoc` | Python protobuf codegen (buf's `protoc_builtin` plugin type needs the real compiler, not a hosted one) | `winget install Google.Protobuf` | apt: `sudo apt-get install protobuf-compiler`, brew: `brew install protobuf` |
| `gitleaks` | Secret scanning in the pre-commit hook | `winget install gitleaks.gitleaks` | `brew install gitleaks` |
| `protoc-gen-connect-openapi` | OpenAPI for the ConnectRPC services, generated with the server code; the pre-commit hook needs it to regenerate `docs/api/` | No winget package. Download `protoc-gen-connect-openapi_<version>_windows_amd64.tar.gz` from [its releases](https://github.com/sudorandom/protoc-gen-connect-openapi/releases), check it against `checksums.txt`, extract `protoc-gen-connect-openapi.exe` into `%LOCALAPPDATA%\Programs\protoc-gen-connect-openapi\`, and add that folder to the user `PATH` | The matching `linux_amd64` / `linux_arm64` / `darwin_all` archive from the same releases page, extracted onto `PATH` (e.g. `/usr/local/bin`) |
| `act` | Run GitHub Actions workflows locally, without pushing | `winget install nektos.act` (or `choco install act-cli`) | `brew install act` |
| `shellcheck` | Lints the deployment scripts in `infra/deploy/`; the pre-push hook requires it | `winget install koalaman.shellcheck` | apt: `sudo apt-get install shellcheck`, brew: `brew install shellcheck` |
| NSIS | Builds the desktop app's Windows installer | `python scripts/install_nsis.py` | not needed |
| `gh` | GitHub CLI: `/pr-precheck` pushes and opens pull requests with it, and attaches diagrams | `winget install GitHub.cli` | `brew install gh`, or the packages at <https://github.com/cli/cli#installation> |

**Before running `scripts/install_nsis.py`, tell the developer that Windows is about to show an
administrator (UAC) prompt, and wait for them to confirm.** The script downloads NSIS's setup
program, checks it against a pinned SHA-256, and installs it to `C:\Program Files (x86)\NSIS`.

**`protoc-gen-connect-openapi` must be v0.28.0**, so every developer's committed API spec
(`docs/api/`) comes out the same. Check with `protoc-gen-connect-openapi --version`. The deploy
images generate their own code, so `apps/server/deploy.Dockerfile` pins it too, along with `buf`
and `protoc` (and `apps/web/deploy.Dockerfile` pins `buf`). Bump the versions here and the
versions and SHA-256s there together.

**`act` must be 0.2.86 or newer** — older versions carry known advisories fixed in that release
([CVE-2026-34041](https://github.com/nektos/act/security/advisories/GHSA-j5j2-9v57-2vfw)). Check
with `act --version`; `winget upgrade nektos.act` / `choco upgrade act-cli` (elevated) fixes an old
one.

**`gh` must be 2.99 or newer**, the first version whose `--attach` flag adds images to pull
requests. Check with `gh --version`; `winget upgrade GitHub.cli` fixes an old one. Then sign in once
with `gh auth login`, which opens a browser, so ask the developer to run it themselves.

**Stacked pull requests** need GitHub's official extension: `gh extension install github/gh-stack`
(check with `gh stack --help`). `/pr-precheck` uses it to link a multi-PR change into one stack.

**PR Lens** draws a diagram of every pull request. It has two halves, and neither needs an account
or a model key:

- **The GitHub App** is installed once on the organization by an admin, so a developer installs
  nothing. Tell the developer that its comment on their first pull request is the check that it works.
- **The local CLI** is `/pr-precheck`'s fallback when the App is unavailable. It runs through `npx`,
  so there is nothing to install, but fetch it once now so the first real use is not a surprise.
  Take the pinned package from the _Diagram_ step of `.claude/skills/pr-precheck/SKILL.md` and run
  `npx --yes <that package> --version`; it prints the pinned version. Never run its `analyze`
  (needs a paid model key) or `canvas` (uploads to prlens.dev) commands.

`pnpm` is installed with `npx get-pnpm`, the npm-based installer from <https://pnpm.io/installation>.
On Windows, run it from PowerShell rather than Git Bash. It needs Node 22.22 or newer.

`gitleaks` is required: without it the pre-commit hook cannot scan for secrets and will warn on
every commit.

`act` needs Docker (already a prerequisite above) for the repo's Linux jobs, which run in
containers built from `.actrc`'s image mapping. A Windows-only job — such as the desktop app's
packaging job — can't be emulated in a Linux container; test one of those by running `act` on an
actual Windows machine with `-P windows-latest=-self-hosted`, which skips Docker and runs the
job's steps on the host directly.

Each `winget` install and `get-pnpm` edits `PATH`; open a new shell before the tools resolve.

If a package manager is unavailable, point the user at the project's releases page rather than
guessing an alternative install path.

## 3. Wire up git hooks

```
git config core.hooksPath .githooks
```

This is per-clone and is not inherited, so a fresh clone always needs it. Verify with
`git config core.hooksPath`, then confirm the hooks are executable.

Then set up Git LFS for this clone and fetch its files (the sample prints in `packages/sample-prints/`):

```
git lfs install --local --skip-repo
git lfs pull
```

`--skip-repo` sets up the LFS filters without trying to install LFS's own hooks, which
`core.hooksPath` replaces; `.githooks/pre-push` uploads LFS files itself. Without `git lfs pull` the
sample prints are small pointer files, and the checks that read them stop with that command.

The current expected layout: `.githooks/pre-push` is a thin dispatcher; shared helpers live in
`.githooks/pre-push.d/_lib.sh`, and each service's own checks live in
`.githooks/pre-push.d/<service>/check.sh`. Confirm `.githooks/pre-push.d/` exists and is non-empty.
If it does not match, the clone is probably on an older branch: say so and ask, as described at the
top of this skill.

## 4. Install dependencies

| Condition | Command |
|---|---|
| `pyproject.toml` exists | `uv sync` |
| root `pnpm-workspace.yaml` exists | `pnpm install` from the repository root |
| `apps/desktop/backend/pyproject.toml` exists | `uv sync --project apps/desktop/backend` |
| `apps/server/pyproject.toml` exists | `uv sync --project apps/server` |
| `apps/desktop/frontend/package.json` exists | included by the root workspace install; run `pnpm approve-builds --all` from the repository root once if pnpm blocks esbuild's postinstall script |
| `apps/web/package.json` exists | included by the root workspace install; run `pnpm approve-builds --all` from the repository root once if pnpm blocks esbuild's postinstall script |
| `packages/ui-tests/package.json` exists | after the workspace install, `pnpm --dir packages/ui-tests exec playwright install chromium` once per machine: the browser the Playwright tests drive, about 170 MB, kept in Playwright's own cache outside the repository |

## 5. Generate API code

Each template covers one language and is invoked through the shared script rather than calling
`buf generate` directly, so the local-plugin `PATH` handling for TypeScript lives in one place:

| Condition | Command |
|---|---|
| `buf.gen.python.yaml` exists | `uv run --project packages/proto/utils python scripts/generate_proto.py buf.gen.python.yaml` |
| `buf.gen.desktop_ts.yaml` exists and `apps/desktop/frontend/node_modules` exists | `python scripts/generate_proto.py buf.gen.desktop_ts.yaml --node-modules apps/desktop/frontend/node_modules` |
| `buf.gen.server.yaml` exists | `uv run --project apps/server python scripts/generate_proto.py buf.gen.server.yaml` |
| `buf.gen.web_ts.yaml` exists and `apps/web/node_modules` exists | `python scripts/generate_proto.py buf.gen.web_ts.yaml --node-modules apps/web/node_modules` |
| `buf.gen.slicer_ts.yaml` exists and `packages/slicer/node_modules` exists | `python scripts/generate_proto.py buf.gen.slicer_ts.yaml --node-modules packages/slicer/node_modules` (both frontends import `@armada/slicer`, so they type-check only after it) |

`python scripts/generate_proto.py --all` runs every row above in its own environment and skips a
TypeScript row whose `node_modules` is missing. Use it to regenerate everything later; run the
rows one at a time here when a failure needs to be pinned to one template.

(Step 4 installs dependencies before this step generates code, so the local plugins are already
present: the frontends' `protoc-gen-es` for the TypeScript rows. The Python row runs through
`uv run` because `protoc-gen-connectrpc` is a dev dependency of `packages/proto/utils`, and
`uv run` puts that virtualenv's executables on `PATH` for `buf` to find.)

The Python row writes one shared copy, `packages/proto/utils/src/proto_utils/gen/`, which the server
and the desktop backend both import; the server row writes only its API documentation data.
This produces the Python code and TypeScript clients from `packages/proto`. The output
is gitignored and must exist before anything type-checks. Every template sets `clean: true`, so each
run deletes that template's output folders before regenerating them; re-running a row is always safe.

## 5a. Fetch the slicer engine

If `packages/slicer-engine/engine.pin.json` exists, run:

```
python scripts/fetch_slicer_engine.py
```

It downloads the pinned CuraEngine WebAssembly release into `packages/slicer-engine/gen/` (gitignored),
checking every file's SHA-256 and, because `gh` is installed and signed in, its build attestation. Both
frontends fail to build and type-check without it. Re-running it is always safe.

## 5b. Check TypeScript style

The root ESLint and Prettier configurations cover the web app, desktop frontend, and TypeScript
workspace packages. After generating API code, run:

```
pnpm lint
pnpm format:check
```

Use `pnpm format` to apply the shared formatting rules.

The pre-commit hook also formats staged TypeScript files and stages the formatted result. It stops
if a selected file has additional unstaged edits, so those edits are not accidentally included.

## 6. Prepare configuration

For every `*.example.*` file under `config/`, and for `.env.example` at the root, create the real
file if it is missing by copying the example.

**Never overwrite an existing config file** — it holds the developer's own values.

Afterwards, list every file created and tell the user which values they must fill in themselves.
Placeholder values such as `REPLACE_ME` will not work.

The exception is `config/compose.*.env`: leave their `REPLACE_ME` values alone.
`scripts/compose_run.py` replaces each one with a generated secret on first run, and never touches
a value that is already real.

## 6b. Configure the AI audit log

This project is coursework, and `.integrity/POLICY.md` requires that agent sessions be logged.
Two values in `.env` control it.

**`AI_AUDIT_LOG_DIR`** — ask the developer for the path, and tell them plainly:

> This must be the **OneDrive shortcut to the team's shared `ai-audit-log` directory**, not a
> folder on your machine. A local path will appear to work while logging nothing to anyone but
> you.

**`AI_AUDIT_AUTHOR`** — their name as `firstname.lastname`, matching the branch naming
convention. Suggest a value derived from `git config user.name`, but have them confirm it.

Write both into `.env`, then **prove it works** rather than assuming:

```
python scripts/export_ai_audit.py
```

A path that is set but wrong is worse than one that is unset, because nothing will complain
again. If the script reports a problem, fix it here — do not move on.

## 6c. Read the integrity policy

`.integrity/POLICY.md` is required reading before their first commit. Point them at it and
summarise the parts that change their daily work:

- AI-assisted commits carry an AI Use Statement; `/commit-message` composes it, and the
  developer writes the `Verified:` field themselves.
- Design decisions happen in plan mode, with options and trade-offs.
- Third-party library forks live in **sibling directories beside this repository, never inside
  it**. Some are confidential.
- Sponsor and personal data never go into a prompt.

Copilot sessions are not exported automatically. If they use Copilot, they run
`/export-ai-integrity` themselves.

## 6d. Connect Jira

Decisions are tracked in Jira. Agents read them through the official Atlassian MCP server.

**Claude Code** reads `.mcp.json` at the repository root and will ask the developer to approve
the server the first time they start a session. Have them approve it, then run `/mcp` and
complete the OAuth sign-in in the browser.

**Copilot CLI** has no repository-level MCP configuration — it is per-user. Copilot users run:

```
copilot mcp add --transport http atlassian https://mcp.atlassian.com/v2/mcp
```

Then ask for two values and write them into `.env`:

| Variable | Value |
|---|---|
| `JIRA_SITE_URL` | Their Atlassian site, e.g. `https://your-site.atlassian.net` |
| `JIRA_PROJECT_KEY` | The project abbreviation used in ticket IDs and branch names |

**Prove it works** rather than assuming. Ask the agent to call `getAccessibleAtlassianResources`
and confirm their site is listed. A connection that authenticates against the wrong site will not
complain later.

Neither value is ever committed. The repository holds only the generic endpoint.

## 6e. Set up Bruno collections

Not applicable if `bruno/` doesn't exist in the repository. Otherwise, run this regardless of
whether Bruno itself is installed (see step 1) — it's cheap, and it leaves the collections ready
the moment the developer opens the app, rather than the first time they need it.

1. Create `bruno/.env` from `bruno/.env.example` if it's missing, same rule as step 6: never
   overwrite an existing one.
2. Copy every collection under `bruno/public/` into `bruno/private/`, using the repo's own
   script for each:

   ```sh
   bash bruno/copy_collection.sh <collection-name>
   ```

   Run it once per subdirectory of `bruno/public/`. It overwrites any existing private copy of
   that collection, renames it with a `_private` suffix, and copies `bruno/.env` into it — see
   `bruno/README.md`.

On Windows, run this in Git Bash.

## 7. Start the development stack

If `infra/dev/compose.yaml` exists, start it with the Docker daemon running:

```
python scripts/compose_run.py dev
```

This builds and starts the server and web app with live reload, plus Postgres, Garage, Keycloak
and Mailpit, and stays in the foreground following the logs, so run it in the background. It copies
in the generated code from step 5, and builds the deploy stack's mail image to create Mailpit's
certificate. Wait until `docker compose -p armada-dev ps` shows `db`, `garage-s3-storage`,
`keycloak-db`, `keycloak`, `mailpit`, `server` and `web` healthy. Keycloak is the slowest to
start, so allow it a minute or two.

The stack migrates the database itself: its one-shot `migrate` service applies
`apps/server/migrations/` and seeds the development data (`apps/server/dev_seed.py`) before the
server starts. Confirm it with `docker compose -p armada-dev ps -a`, which shows `migrate`
exited with code 0, and read `docker compose -p armada-dev logs migrate` if it did not.

If it fails with "Ports are not available" on 5432, a Postgres installed natively on the machine
holds that port. Set `DB_PORT` to a free port in `config/compose.dev.env` and run it again.

If Keycloak misbehaves, its volume may hold a stale realm: delete it and start again, as "Realm" in `infra/dev/README.md` shows.

## 7b. Check for stale domain directories

Before running tests, inspect the immediate subdirectories of these roots when they exist:

- `packages/core-domain/src/core_domain/` (exclude `ddd`, `ids`, and `__pycache__`)
- `apps/server/api/domains/` (exclude `__pycache__`)
- `apps/desktop/backend/src/armada_domains/` (exclude `__pycache__`)

The structure tests treat every remaining directory as a domain. A checkout can leave an obsolete
directory containing only ignored Python bytecode after its source was removed, causing those tests
to fail.

For any candidate without the expected `entities.py` (core) or `repository.py` and `service.py`
(server and desktop), inspect its entire contents, including ignored and hidden files, and check
Git for tracked files under it. A directory is a cleanup candidate only if it has no tracked files
and contains nothing except an optional `__pycache__/` directory with `.pyc` files. Do not follow
symlinks or reparse points. Report exact candidate paths and ask the developer for approval before
deleting them; delete only the approved, rechecked paths. If a candidate contains anything else,
is a symlink or reparse point, or its status is uncertain, leave it untouched and report it for
investigation. Report when there are no candidates.

## 8. Run the tests

Run whichever apply, and report results honestly — including failures:

```
uv run --directory apps/server pytest -q
uv run --directory apps/desktop/backend pytest -q
pnpm --dir apps/desktop/frontend exec vitest run
pnpm -r test --run
```

The server and desktop each have their own project, which the root-level `uv run pytest` does not
reach. The desktop tests import generated code, so step 5 must have run.
The web package declares Vitest for its own tests; the workspace install supplies it.

The browser tests are separate, since they need the Chromium installed in step 4 and start their
own dev servers: `pnpm --dir packages/ui-tests test:browser` for ui-kit and
`pnpm --dir apps/web test:browser` for the web app. The web suite needs the generated code from
step 5, the slicer engine and the sample prints, as the web app does.

The server's command runs two suites, which CI runs as separate steps: `tests/unit`, which needs
no Docker, and `tests/integration`. The pre-push hook runs only `tests/unit` unless
`PRE_PUSH_EXHAUSTIVE=1` is set, so pushing never needs Docker. Run one alone with
`uv run --directory apps/server pytest tests/unit` or
`uv run --directory apps/server pytest tests/integration`.

The server's integration tests start and stop their own Docker stack, separate from the dev stack,
so the Docker daemon must be running. Without it they fail rather than skip. The first run also
pulls the stack's images, so it takes longer.

The server's end-to-end smoke tests, `uv run --directory apps/server pytest e2e`, are not part of
onboarding. They need a running deploy stack with a test client and users in its Keycloak, which
`apps/server/e2e/README.md` describes. Mention them, but do not run them here.

A fresh clone should have passing tests. If they fail, that is a real problem worth surfacing, not
something to skip past.

## 9. Run the app

Skip this step if `--skip-app` was passed.

| App | Condition | Command |
|---|---|---|
| Server | `infra/dev/compose.yaml` exists | Already running from step 7: `http://127.0.0.1:8000`; check `/api/health_check`. If Docker can't run, `python apps/server/dev_run.py` is the native fallback; set the `FILE_STORE_*`, `DB_*`, `AUTH_*` and `IDENTITY_*` variables from `apps/server/README.md` ("Running natively") first. Without the dev stack's Garage, Postgres or Keycloak the server still starts, but its dependency check reports `file_storage`, `database`, or `identity_provider` and `identity_provider_accounts`, as `fail` |
| Web | `infra/dev/compose.yaml` exists | Already running from step 7: `http://127.0.0.1:5174` |
| Keycloak | `infra/dev/compose.yaml` exists | Already running from step 7: the admin console is `http://localhost:5174/auth/admin`, signing in with `KEYCLOAK_ADMIN_USERNAME` and `KEYCLOAK_ADMIN_PASSWORD` from `config/compose.dev.env`. Always use it through 5174, not its debug port 8080; see `infra/dev/README.md` |
| Mailpit | `infra/dev/compose.yaml` exists | Already running from step 7: every email the dev stack sends shows at `http://localhost:8025`. Its SMTP port, `localhost:1025`, needs TLS and the login `server` / `MAIL_SERVER_PASSWORD` from `config/compose.dev.env`; see `infra/dev/README.md` |
| Desktop | `apps/desktop/backend/pyproject.toml` exists | `python apps/desktop/dev_run.py` |

`python apps/desktop/dev_run.py --dev` is the desktop's hot-reload alternative, not needed for
this verification run; the dev stack from step 7 already reloads the server and web app. Report the
server and web URLs; the desktop app opens its own native window. Leave everything running.

The desktop's first launch creates `%APPDATA%\<exe name>\settings.dev.yaml`, pointing at the dev
stack's server and, for sign-in, at its Keycloak through `http://localhost:5174` with the
`armada-desktop` client. To use another server, edit `server_url` (and `auth_issuer`) there and
restart the app. An installed build reads `settings.yaml` in the same folder, which starts empty
and must be set before the app can reach a server or sign in.

Signing in from the desktop's Log in page opens the default browser at Keycloak. If Keycloak
answers "Client not found", its `armada` realm predates the `armada-desktop` client: reload the
realm as `infra/dev/README.md` describes, or add the client in the admin console with the
settings in `infra/deploy/armada-realm.json`.

## 10. Open the documentation

The docs are hand-written HTML and need no build step. Open `docs/index.html` in the default
browser:

- Windows: `start docs/index.html`
- macOS: `open docs/index.html`
- Linux: `xdg-open docs/index.html`

## 11. Summarise

Tell the developer:

- What was installed and what was already present
- Which steps were not applicable, and why
- Any config files they must fill in before the app will work
- Where the app and docs are running
- That `AGENTS.md` is the conventions they are expected to follow, and `HANDOFF.template.md` is
  what they copy to `HANDOFF.md` to track their own session state
- That `.integrity/POLICY.md` is required reading before their first commit, and whether their
  audit log exported successfully
- Whether Jira is connected, and that decision history is found by running `git blame` on the
  code and looking up the ticket from the commit message
- Whether Bruno is installed, and that its collections were copied into `bruno/private/` ready
  to use either way
