# Agent Instructions: `apps/server/`

Path-scoped instructions for the application server. The root `AGENTS.md` still applies in full;
this file adds only what is specific to the server. The commands a person types to run it are in
`README.md` beside this file.

The server is authoritative: it owns every entity's state, and its domains follow the root
`AGENTS.md` DDD section. Domain rules belong in `packages/core-domain/` and adapter
implementations in `plugins/`, never here.

## Layout

| Path                   | Owns                                                                      |
| ---------------------- | ------------------------------------------------------------------------- |
| `api/main.py`          | ASGI entry point and composition root: builds infrastructure, hands it to domain services, and passes them to `build_app` |
| `api/app.py`           | `build_app`: the app from the services it is handed, with every route, RPC mount and middleware. Production and the unit tests' `fake_app` both build the app through it, so it imports no plugin or adapter |
| `api/domains/`         | Domains: a repository port and a service per domain. Every port extends a `core_domain.ddd` `Abstract*Repository` base, and its adapter inherits it; a repository over state another service owns, such as printers, only reads it. Commands to the printer server go through the fleet domain's `PrinterInfrastructure` port, `fleet/printer_server.py`, with one command ID per action |
| `api/infrastructure/`  | The server's own persistence behind those ports, and the adapters over plugins. A domain's SQL repository (`<domain>_sql.py`, on `SqlRepository`) is what the server runs; its in-memory one (`<domain>_memory.py`) serves tests, or the server until that domain has a SQL repository |
| `api/infrastructure/postgres_database.py` | The connection pool to Postgres, opened by the lifespan and probed by the health check |
| `api/infrastructure/sql_repository.py` | Base for a domain's SQL repository adapter: a transaction, with database failures as `Unavailable` |
| `api/infrastructure/enum_ids.py` | The UUID the database stores for each enum member. Never change or reuse one |
| `api/infrastructure/dev_data.py` | The one set of development data: the in-memory repositories start with it when `DEV_DATA` is set (the dev stack, `dev_run.py` and the integration tests; never a deployment, which gets the stub printers idle and holding no job), tests use its IDs, `dev_seed.py` writes it |
| `migrations/`          | Every migration, grouped by what it changes and then by implementation: `database/postgres/` and `identity_provider/keycloak/` |
| `migrations/database/postgres/`, `alembic.ini` | Alembic migrations, and the database step `migrate.py` runs. Foreign keys only inside a domain; enum columns are `uuid` from `enum_ids.py`. `alembic.ini` holds no connection details |
| `migrations/migrate.py` | The deploy stack's migration entry point, run by its `migrate` service as `python -m migrations.migrate`: `alembic upgrade head`, unless the database is ahead of this image, then the deployment's identity provider migrations |
| `migrations/identity_provider/` | Identity provider migrations: the provider-neutral runner, and a folder per provider such as `keycloak/`. See _Identity provider migrations_ below |
| `dev_seed.py`          | Writes `dev_data.py` into the development database, run by the dev stack's `migrate` service. Never run by a deployment |
| `send_test_email.py`   | Sends one test email to a user through the notification service. See _Email_ |
| `tests/`, `e2e/`       | The server's tests. `tests/AGENTS.md` holds their layout and rules; `e2e/README.md` has the end-to-end setup |
| `api/plugins.py`       | Builds the plugins each deployment chose in config, such as `FILE_STORE_BACKEND`, from the settings in `api/infrastructure/<domain>/` |
| `api/infrastructure/<domain>/` | A plugin's adapter and its settings (the pydantic-settings classes and backend name), grouped by the domain they serve, such as `content_asset/` and `auth/` |
| `api/common/authentication.py` | `Role`, `Caller` and the current caller, which only `authenticated_as` sets. A caller's `subject` is the identity provider's ID, not a `UserId` |
| `api/common/access_policy.py` | `ACCESS`, the roles allowed on each endpoint. Every endpoint must be listed: an unlisted one allows no role. The most specific row wins, so one procedure can override its service |
| `api/middleware/authentication.py` | Verifies the bearer token (bad token: 401, no token: no caller), then checks `ACCESS`. A refusal is logged, and rejected with 401 or 403 only when `AUTH_ENFORCE` is set |
| `api/infrastructure/auth/oidc_access_tokens.py` | Wraps the `TokenVerifier` plugin: its result becomes a `Caller`, a rejected token `InvalidAccessToken`, an outage `Unavailable` |
| `api/services/`        | Connect handlers: translate between the wire and domain services, composing several where an RPC spans domains. No rules. `PrinterPoller` is the same kind of composer, run by the lifespan instead of a request |
| `api/routers/`         | REST routes that do not fit Connect, such as the health check and file bytes. Built from services handed in by `api/app.py`; domain errors go through `domain_errors_as_http()`. Prefer Connect; REST only where Connect cannot work |
| `api/common/`          | Shared code internal to the server, such as constants, `health.py` and `openapi.py`. Imports nothing from the rest of `api`; import-linter enforces it |
| `api/middleware/`      | ASGI middleware wrapping every request, REST and Connect alike |
| `api/lifespan.py`      | Startup and shutdown: configures logging and opens the infrastructure |
| `api/logging_config.py` | structlog configuration |
| `api/gen/`             | Generated code, including `openapi/`. Gitignored                          |
| `dev.Dockerfile`, `deploy.Dockerfile` | The development image (generated code copied from the host) and the image that ships (generates its own code with pinned, checksum-verified tools; non-root, no dev dependencies, JSON logs) |
| `*.Dockerfile.dockerignore` | Each image's allow-list for its build context, the repo root. Docker uses it in place of the root `.dockerignore` |
| `dev_run.py`           | Runs `api.main:app` natively on `127.0.0.1:8000`, with `--dev` reloading on changes under `api/`. Stops with a pointer to `/onboarding` if `uv` or the generated code is missing |
| `export_openapi.py`    | Writes the API spec into `docs/api/` |
| `api/routers/brand.py` | `GET /api/brand.css`, the installation's brand as CSS variables, and `GET /api/brand/logo/<theme>`, the logos it links; both with an `ETag` and `Cache-Control: no-cache`. Public, as is `GetBrand`. `UpdateBrand` and `DeleteBrand` are admin-only and refuse a change made from an out-of-date copy |
| `api/common/brand_logo.py` | Checks an uploaded logo before it is stored: an SVG is rebuilt from an element and attribute allowlist (no DOCTYPE, scripts or outside links); a PNG's header and size are checked |
| `ALWAYS_ENFORCED` in `api/common/access_policy.py` | Endpoints refused for a caller `ACCESS` does not allow even while `AUTH_ENFORCE` is off, because they change what every user sees. Add one only for that reason |

## Adding a use case

Follow `print_job`, the worked example:

1. The rule goes on the entity in `packages/core-domain/src/core_domain/<domain>/entities.py`.
2. The use case goes on the domain service in `api/domains/<domain>/service.py`, using `change()`
   when it changes an entity. A rule that needs another domain's fact takes it as a plain value
   or a callback typed by ID, as `PrintJobService.submit` does, never that domain's types.
3. The handler in `api/services/` reads typed IDs with `request_id()`, calls the service inside
   `domain_errors_as_connect()`, and maps the result with the entity's mapper. Where an RPC spans
   domains, the handler calls each domain's service and joins the results, but holds no rules:
   `PrintJobServiceImplementation` passes `FileService.is_uploaded` into `submit` and returns a
   job beside its file.
4. **Always update the Bruno collection when an RPC is added or changed.** Each RPC has a
   request in `bruno/public/server_collection/<domain>/`, whose body matches the RPC's current
   request message. A new domain gets its own folder. A `Transition<Entity>` RPC gets a
   subfolder of its domain's folder named exactly after the RPC (`user/TransitionUserRole/`),
   holding one request per action, named after the action alone (`Make Guest`), with a
   `folder.yml` like the domain's. A variable a request needs goes in every
   file under `environments/`, holding a seeded ID from `dev_data.py` where there is one. Layout
   and conventions: `bruno/README.md`.

Picture: `docs/domain-architecture.html`.

## Using a plugin

A plugin reaches a domain only through infrastructure: domain service → the domain's port →
an adapter in `api/infrastructure/` → the plugin. `api/main.py` builds the plugin with
`api/plugins.py` and hands it to the adapter, which implements the domain's port in typed IDs
and domain terms, owns the plugin's lifetime and health check, and turns its errors into domain
errors: a missing item becomes `EntityNotFound` for the typed ID, an outage `Unavailable`.
`FileStoreFiles` is the example. A plugin's settings and backend name go in a `<port>_settings.py`, such as `file_store_settings.py`,
beside its adapter in `api/infrastructure/<domain>/`, never in `api/common`. Services, handlers, routes and `api/common/` never import a
plugin or its port, and import-linter enforces it.

## Routes

- **Every route, REST and Connect, is served under `/api`.** Connect clients use
  `http://<host>:8000/api` as their base URL. Mount a new RPC service with `mount_rpc` in
  `api/app.py`; a plain `app.mount` under the prefix returns 404. Connect services mount at their
  generated `path`, so all share one base URL.
- **File bytes are REST**, because Connect cannot stream them from a browser. A
  `Create<Thing>Upload` RPC creates the file record and returns its `upload_url`, an absolute URL
  on the origin the caller reached (the `Host` header, and `X-Forwarded-Proto` behind a proxy).
  - `PUT /api/print-jobs/{print_job_id}/file` stores the raw body as the job's file. It must
    match the record's size and SHA-256, or it is refused with a 400 and nothing is stored.
  - The upload goes through the job, whose rules allow it only while it is a draft with a file:
    409 otherwise, 404 for an unknown job or another user's.
  - Deleting is an RPC, `PrintJobService.DeletePrintJobFile`, since it carries no bytes. It
    detaches the file from the draft, then deletes the record, and its bytes unless another file
    holds the same content. Bytes are stored once per content, under `<sha256>.<file type>`.
  - `GET /api/files/{file_id}` streams the bytes back as an attachment named after the file.
- **Health is exposed twice from one implementation**, `api/common/health.py`:
  `GET /api/health_check` (plain `pass`/`degraded`/`fail`; `?full=true` for JSON with the version,
  `?check_dependencies=true` to run dependency checks; only `fail` is a 503) and
  `POST /api/server.v1.HealthCheckService/HealthCheck` (same options in the request,
  `STATUS_PASS`/`STATUS_DEGRADED`/`STATUS_FAIL` in the response). A failing dependency fails the
  service unless its `DependencyCheck` is `critical=False`, which degrades it instead.
  `identity_provider` is one: requests without a token still work while it is down. So is
  `identity_provider_accounts`: only creating users needs it. So is `mail_server`, listed only
  while mail is on: only sending email needs it.
- **Never put shared objects on `app.state`.** It is untyped, so pyright cannot check reads, and
  tests cannot replace it through `app.dependency_overrides`. Give a REST route what it needs
  through `Depends` or its router factory, a Connect handler through its constructor in
  `api/app.py`, and a domain service through its constructor in `api/main.py`.

## Access tokens

- A request may carry `Authorization: Bearer <access token>` from the identity provider. The
  server checks the token's signature, issuer (`AUTH_ISSUER`), audience (`AUTH_AUDIENCE`) and
  expiry, and reads the caller's roles. A bad token is a 401; a request without one runs with no
  caller.
- It then checks the caller against `ACCESS` in `api/common/access_policy.py`, which lists the
  roles allowed on every endpoint. A refusal is logged as `access would be denied`. With
  `AUTH_ENFORCE=true` it is rejected instead: 401 without a token, 403 for a role not allowed.
- `PrintJobService` handlers (except the staff-only `TransitionPrintJob`, which the access policy
  alone guards) and the print job file upload act for a user, not just a role: `user_resolver` in
  `api/services/request_user.py` finds the user whose `identity_provider_ref` is the token's
  subject. Whatever `AUTH_ENFORCE` says, they refuse a request with no token or no linked
  user (`UNAUTHENTICATED`) and a user who is not active (`PERMISSION_DENIED`). Students see and
  change only their own jobs, and another user's job is reported as unknown. Staff and admin see
  every job.
- `GetUser`, `UpdateUser`, the `FileService` RPCs, the file download and the `AgreementService`
  RPCs about a user's agreements resolve the caller the same way, so they too refuse a request
  with no usable user whatever `AUTH_ENFORCE` says.
  - `UpdateUser` changes only the caller: its request names no user, and no role is exempt.
  - `GetUser` returns the caller, or anyone to staff and admin.
  - `GetAgreement` returns only the caller's own, staff included.
  - Files are for the user who uploaded them, and any file for staff and admin. `ListFiles` leaves
    out the rest.
- **Data that belongs to a user needs an ownership check as well as an `ACCESS` row.** If the RPC
  only ever acts on the caller, take the user from the token and leave the user ID out of the
  request. If it looks something up by ID, put the rule on the entity (`visible_to`,
  `belongs_to`), have the domain service apply it, and report a hidden entity with the same error
  as an unknown one.
- **Students are shown only six statuses**, from `StudentPrintJobStatus` in core-domain: submitted
  is `SUBMITTED`, review and printing steps are `IN_PROGRESS`, completed is `COMPLETED`, rejected
  is `REJECTED`, and failed or cancelled is `NOT_PRINTED`. Their jobs carry no printer or queue ID, and a refusal they can reach never names
  the stored status. `ListPrintJobs` with `own_only` gives staff this view of their own jobs, and
  a status filter matches statuses as the caller sees them. `TransitionPrintJob` returns the real
  status, since the access policy allows only staff to call it.
- Every error body is Connect-shaped, `{"code": ..., "message": ...}`, for REST routes too.
- The issuer and the key address differ in the stacks on purpose: tokens name the public address,
  while the server fetches keys over the internal one. In the deploy stack the issuer defaults to
  `https://<DOMAIN>/auth/realms/armada`; set `AUTH_ISSUER` in `config/compose.deploy.env` when
  `DOMAIN` is `:80`.

## Database

- The dev stack's `migrate` service runs `alembic upgrade head` and then `dev_seed.py` before the
  server starts, so a fresh stack comes up migrated and seeded.
- Migrations live in `migrations/database/postgres/versions/`. Postgres is the only database, so
  `migrations/migrate.py` runs `migrations/database/postgres` directly, with no setting to choose
  one.
- Number each new revision one past the latest (`--rev-id 0002`), so files sort in apply order.
- Deployments run `migrations/migrate.py` from the new image before the server starts. A database
  at a revision the image does not know is left as it is, because the version after a rollback or
  revert runs against the newer schema rather than downgrading it. So a migration should be
  additive: new tables, nullable or defaulted columns. Drop or rename in a later release, once no
  deployed code reads the old shape.
- A migration the previous version's code cannot run against declares `non_additive = True` at
  module level, exactly so. `infra/deploy/release.sh` counts these into the release's
  `SCHEMA_EPOCH`, and `armada` refuses to downgrade a machine below it.
- Development data goes in `api/infrastructure/dev_data.py` with a fixed ID. If its table is not
  seeded yet, add the table to `SEED` in `dev_seed.py`, after the tables it refers to. The seed
  only inserts missing rows and never changes an existing one.
- `tests/integration/business_logic/test_migrations.py` upgrades, seeds and downgrades a throwaway database it
  creates and drops on the integration tests' own Postgres.
- The health check reports the connection as `database`.

Naming, checked against every migration by `tests/unit/test_column_names.py`:

- **ID columns are `id` or `<entity>_id`**, named exactly after what they point at: `printer_id`,
  `print_job_id`, `fleet_section_id`. No prefixes (`assigned_printer_id`, `owner_user_id` are
  wrong). A second column pointing at the same entity is usually duplicated data; find its
  source instead.
- **An identifier from outside the database is `<name>_ref`**, such as `identity_provider_ref` or
  `external_printer_ref`. `_id` always means a row in this schema.
- **The one exception** is a polymorphic pair, `target_type` beside `target_id`.
- **Each fact is stored once.** Who did something and when lives in the domain's event table,
  such as `print_job_events`, not copied onto the entity as `approved_by`/`approved_at`.
- **Timestamps use the `common.v1.TimeStatus` names:** `created_at` and `updated_at` on every
  table (only `created_at` on an append-only one), and `deleted_at` or `expires_at` where the
  row has that lifecycle.

Picture: `docs/database-schema.html`.

## Identity provider migrations

An identity provider keeps configuration the database migrations cannot reach, such as Keycloak's
realm. Its changes are migrations under `migrations/identity_provider/<provider>/`.

- **Provider-neutral code:** `migrations/identity_provider/runner.py` holds the runner, which
  orders the files, applies them and records each one, and the `RevisionStore` protocol.
- **One folder per provider:** each `<provider>/` holds a `RevisionStore` that records the
  revision inside the provider itself, its settings, an entry point, and `versions/`.
- Code under `migrations/` goes in named modules. Every `__init__.py` there stays empty.
- `migrations/migrate.py` runs, after Alembic, the entry `IDENTITY_PROVIDER_MIGRATIONS` gives the
  deployment's `IDENTITY_BACKEND`. A backend with no entry has nothing to migrate.

Rules for every provider's migrations:

- A migration is `versions/NNNN_<slug>.py`, numbered one past the latest in its folder. It
  declares `revision = "NNNN"` and `async def upgrade(client) -> None`, where `client` is the
  provider's own admin client. There is no downgrade.
- **Every upgrade must be safe to run twice.** The revision is recorded only after an upgrade
  finishes, so one that fails part way runs again from the start.
- A provider with no recorded revision is at the baseline, `0000`. One ahead of the image is
  left as it is, as with the database.
- Additive first, as for the database. A migration the previous version's code cannot run
  against declares `non_additive = True` at module level, exactly so, and `release.sh` counts it
  into `SCHEMA_EPOCH`.

To add a provider: give its folder a `RevisionStore`, settings, `main()` and `versions/`, then add
`main()` to `IDENTITY_PROVIDER_MIGRATIONS` under its backend name.

### Keycloak

- **Never edit `infra/deploy/armada-realm.json`.** Keycloak imports it only when the realm does
  not exist yet, so it is a frozen baseline. Every realm change, however small, is a migration in
  `migrations/identity_provider/keycloak/versions/`, and every install imports the baseline and
  then runs them all.
- `upgrade` is handed a `KeycloakAdminClient`, signed in to the realm, and calls its Admin REST
  API through `keycloak.request(method, path, json)`.
- Change realm attributes only through `set_realm_attributes()`, from
  `migrations.identity_provider.keycloak.realm`. A realm update that names
  `attributes` replaces them all, which would also erase the recorded revision.
- The realm records its revision in its own `armadaRealmRevision` attribute.
- Migrations run as the `armada-realm-migrate` client (`IDENTITY_REALM_MIGRATE_SECRET`), which may
  manage the realm and its clients. The server's own `armada-server` account stays limited to
  users. If a migration needs more, that is a new grant in the baseline, so raise it before
  writing it.
- Run them by hand with `uv run python -m migrations.identity_provider.keycloak`.

## Images

- A new path dependency goes in `pyproject.toml` **and** both `*.Dockerfile.dockerignore` files.
- Upgrading a codegen tool bumps its version and SHA-256 in `deploy.Dockerfile` together with
  the version `/onboarding` installs.
- The dev image holds only runtime dependencies: tests, lint and codegen run on the host. Saving
  under `api/` reloads in the container; changing `pyproject.toml`, `uv.lock` or a path package
  rebuilds the image, so rerunning codegen on the host after a `.proto` change is enough.
- The version is read from `pyproject.toml` at startup, so that file is deployed beside `api/`.
- Codegen runs through `uv run --project …` because the ConnectRPC generator,
  `protoc-gen-connectrpc`, is a dev dependency of `packages/proto/utils`, which holds the
  generated Python every app imports.

## API reference

`protoc-gen-connect-openapi` describes the Connect services during server codegen
(`api/gen/openapi/`), FastAPI describes the REST routes, and `api/common/openapi.py` merges them.
Only services mounted with `mount_rpc` are published, so a service defined in the contract but not
yet implemented stays out of the spec, and out of the `ACCESS` completeness test.
The result is served at `/api/openapi.json`, `/api/docs` (Swagger UI) and `/api/redoc`, under
the API prefix so the deployed reverse proxy forwards them, and `export_openapi.py` writes it into
`docs/api/` for `docs/api.html`. The pre-commit hook runs codegen and the export when files under
`api/`, `packages/proto/`, `pyproject.toml` or `buf.gen.server.yaml` are staged, stages the result,
and blocks the commit if it cannot. By hand:
`uv run --project apps/server python apps/server/export_openapi.py` (add `--check` to report stale
files without writing). Never edit `docs/api/`; a unit test fails if it does not match what the
server serves. Descriptions come from `.proto` comments and REST route docstrings.

## Logging

- Log through structlog with key-value pairs, never formatted strings:
  `structlog.stdlib.get_logger(__name__).info("printer claimed", printer_id=printer_id)`.
- `RequestContextMiddleware` binds `request_id` (a fresh UUID used only for logging, never read
  from or returned in a header), `method` and `path` (the procedure, for Connect), and logs one
  `request finished` line per request with `status` and `duration_ms`, replacing uvicorn's access
  log.
- `LOG_FORMAT` is `json` by default (the deploy image) or `console` (`infra/dev/compose.yaml`,
  `dev_run.py`).
- A processor added to `SHARED_PROCESSORS` in `api/logging_config.py` runs on every line,
  including uvicorn's and other libraries'. `lifespan.py` applies the configuration at startup,
  so the few lines uvicorn prints before then keep uvicorn's own format.

## Email

- **The notification domain sends email** through its `Emails` port: `EmailSenderEmails` over the
  `EmailSender` plugin chosen by `MAIL_BACKEND` (`smtp`, the `email-smtp` plugin). Every setting
  is `MAIL_*`, read by `api/infrastructure/notification/email_sender_settings.py`. **Mail is off
  while `MAIL_FROM` is empty**: a send is refused and its notification recorded as failed.
- **Sends are implicit TLS only**, verified against `MAIL_CA_FILE`, after logging in. There is no
  plaintext fallback. The `mail_server` health check does the same, sending nothing.
- **A mail error never holds the recipient's address**: the plugin removes it, so the error can be
  logged.
- **A notification is stored before its email is sent**, and its ID is the email's envelope ID,
  so every delivery report finds it. Status: PENDING, then SUBMITTED once the mail server queues
  it (FAILED if it refuses), then DELAYED, DELIVERED or FAILED from delivery reports.
  DELIVERED and FAILED are final; recording a report twice changes nothing.
- **Delivery reports are read from the Maildir at `MAIL_REPORTS_DIR`** every
  `MAIL_REPORTS_INTERVAL` seconds (default 60) by `DeliveryReportPoller`. Unset, as in the dev
  stack, where Mailpit sends none, no poller runs. A message that is not a genuine report, names an
  unknown notification, or contradicts a final status changes nothing, and is logged and removed.
  A report is removed only after its status is saved.
- **The deploy stack runs the server as uid and gid 2525**, the owner of the mail server's reports
  Maildir, whose files only that user can read. The server image must keep writing no files.
- **Send a test email** with `send_test_email.py <user id> [--to <address>]`, inside the server's
  container or natively with `DB_*` and `MAIL_*` set. Commands: `README.md`.

## Writing tests

Read `tests/AGENTS.md` before writing or changing a test here, including under `e2e/`. It sets the
standard for the server's tests. Where an existing test disagrees with it, follow `tests/AGENTS.md`.
