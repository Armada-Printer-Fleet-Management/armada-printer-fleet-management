# Agent Instructions: `packages/proto/`

The API contract every service and client is generated from. The root `AGENTS.md` still applies
in full; this file adds the rules for shaping the contract. `README.md` beside it is the human
front door and never restates these rules.

## Domain-driven layout

Packages follow the domains of the database schema diagram, `docs/database-schema.html`. There
are five kinds:

| Kind | Packages | Holds | May import |
| --- | --- | --- | --- |
| ID kernel | `id.v1` | One strongly typed ID per entity | nothing |
| Shared units | `common.v1` | Base units every package reuses (`TimeStatus`, `PageRequest`/`PageResponse`, `Violation`) | `google.protobuf.*` |
| Application identity | `organization.v1` | `OrganizationInfo`, the identity every application shares, read from `organization.json` | domains, `common.v1`, `google.protobuf.*` |
| Domain | `auth.v1`, `brand.v1`, `content_asset.v1`, `print_job.v1`, `fleet.v1`, `queue.v1`, `legal.v1`, `print_preparation.v1` (with `print_preparation.slicing.v1` and `print_preparation.validation.v1`) | One bounded context's entities, value types and enums | `id.v1`, `common.v1`, `google.protobuf.*`, and its own sub-domains |
| Server (API layer) | `server.v1` (remote server), `printer_server.v1` (on-premise printer server) | Services, RPCs and their request/response messages | domains, `id.v1`, `common.v1`, `google.protobuf.*` |
| Desktop IPC | `desktop.v1` | Messages only the desktop's IPC bridge carries, between its backend and its frontend. Never tokens | domains, `id.v1`, `common.v1`, `google.protobuf.*` |

Never put domain types in `common.v1`. It holds only units with no domain meaning. Something the
whole application needs from a domain, such as its legal documents, goes in `organization.v1`,
which may import domains; `common.v1` importing one would make a package import cycle.

- **Domains couple by ID only.** A domain package never imports another domain package. A job
  refers to its file as `id.v1.FileId file_id`, never by embedding `content_asset.v1.File`.
- **The folder is the package, and the file is the entity.** A domain's entity lives in
  `<domain>/v1/<entity>.proto` (`fleet/v1/printer.proto` holds `fleet.v1.Printer`); a type that
  only serves one entity, such as `content_asset/v1/file_upload.proto`, sits beside it.
- **A large domain splits into sub-domains** at `<domain>/<sub>/v1/`, package `<domain>.<sub>.v1`.
  Types shared by its sub-domains stay in `<domain>/v1/`.
- **A domain with no tables**, such as `print_preparation`, is a domain here and in code, but is
  never drawn on the schema diagram: that page shows persisted domains only.
- **Composition happens in server packages.** When a response needs data from several domains,
  the server message carries each one side by side, e.g. `GetPrintJobResponse { print_job, file }`.
- **A service lives with the server that serves it**, not with a domain. Name services after the
  entity they expose (`PrinterService`, `PrinterQueueService`), not after the domain or the
  server, following resource-oriented design ([AIP-121](https://google.aip.dev/121)).

### Adding a domain or entity

1. Create `<domain>/v1/<entity>.proto` with `package <domain>.v1;`. A domain's name comes from
   the schema diagram; add it there too.
2. Create `id/v1/<entity>_id.proto` holding `<Entity>Id`.
3. Expose it through a service in the server package that owns it.

## Strongly typed IDs

Every identifier crosses the wire as an `id.v1` message, never a bare `string`. Each entity has
its own type, so passing a printer's ID where a job's belongs is a compile error in the generated
TypeScript and a pyright error in Python. That is caught at build time, for every developer and
agent, rather than in review.

- Every `id.v1` message is `<Entity>Id { string value = 1; }`, and the value is a UUID.
- One file per entity in `id/v1/`, named `<entity>_id.proto`, headed by the comment
  "Strongly typed DDD domain ID". Adding an entity adds a file, so concurrent work does not
  collide.
- An entity's own ID field is `id`, typed `id.v1.<Entity>Id`.
- Every other ID field is named exactly after its type: `printer_id` holds `id.v1.PrinterId`.
  No prefixes or suffixes (`assigned_printer_id`, `current_print_job_id` are wrong). Plural
  `printer_ids` for repeated.
- `packages/proto/utils/tests/test_typed_ids.py` enforces all of the above.

## Naming

- Keep names minimal and consistent: `filename`, `user_id`, `user_notes`, `time_status`. Drop
  any word the message already implies (`original_`, `owner_`, `status_`).
- Requests and responses are `<Rpc>Request` / `<Rpc>Response` (buf STANDARD).
- Stay vendor-neutral. No printer-vendor formats or terms in names: `FILE_TYPE_CGCODE` covers
  every compressed GCODE format. Vendor specifics belong in adapters.

## Enums

- `_UNSPECIFIED = 0` and is never valid. Values are prefixed with the enum name.
- **Append only by default.** Removing or renumbering a value is a breaking change: CI flags it,
  and it lands only when the PR carries the `proto-breaking-change` label to confirm it is intended.
- Mark staff-only values in their comment (`PRINT_JOB_STATUS_UNDER_REVIEW`).
- `UserRole` is numbered from least to most access, but never compare roles numerically. Check
  for the roles a permission allows.
- The database stores its own stable IDs for enum values and maps them to these enums in
  persistence code. The wire carries the enum.

## Base units

`common.v1` holds base units, such as `TimeStatus` and `PageRequest`/`PageResponse`. Check it
before building a new proto, and reuse or extend a base unit rather than adding a parallel shape.

**Violations.** Every problem reported to a person wraps `common.v1.Violation` (severity and a
plain-language message) in its domain's own kind, which adds a typed `<Kind>ViolationCode` enum and
any domain fields, such as `print_preparation.validation.v1.PrintViolation`'s location. A new
problem is a new code value. A domain never embeds another domain's violation kind.

## Patterns

**The entity comes first.** Create the domain entity as a draft before anything is attached to
it. Dependents link to an entity that already exists, so every link is visible in the contract.
For print jobs: `CreatePrintJob` → `CreatePrintJobUpload` → PUT → `SubmitPrintJob`.

**Large-file upload pair.** Never put file bytes in an RPC; browsers cannot stream them through
Connect.

1. `Create<Thing>Upload(<thing>_id, content_asset.v1.FileUploadMetadata)` creates the
   `content_asset.v1.File`, links it to the entity, and returns a
   `content_asset.v1.FileUploadSlot { file_id, upload_url }`
   (call 1 of 2). Calling it again replaces the file.
2. The client HTTP PUTs the raw bytes to `slot.upload_url` (call 2 of 2). The slot expires a
   server-configured time after the file's `time_status.updated_at`.

Reuse the `content_asset.v1` upload types and comment both calls as a pair.

**Status transitions.** Staff-driven changes to an entity go through a `Transition<Entity>` RPC
with a `oneof action`, one nested message per action carrying exactly the fields that action
needs. Add an action as a new oneof case. An entity whose state has independent parts, or whose
parts need different permissions, gets one RPC per part, named `Transition<Entity><Part>`
(`TransitionUserStatus`, `TransitionUserRole`). Statuses set by printers or other services are
reported by those services, not requested through these RPCs.

**Idempotent commands.** A command that causes a physical action carries an `id.v1.CommandId`
chosen by the caller. A retry with the same ID returns the first result.

## Kept out of the contract

- **Access tokens and the caller's identity.** The token travels in the `Authorization` header and
  the server reads the caller from it, so do not add actor fields or auth headers to messages. The
  `user_id` fields marked TEMP in `agreement_service.proto` are due for removal; do not copy them.
- **Storage keys and file paths.** Files are referenced by `id.v1.FileId` only.

## Checks

| Check | Command |
| --- | --- |
| Lint, including a comment on every element | `buf lint` |
| No unconfirmed breaking change against `main` (CI: `proto-breaking.yml`; the `proto-breaking-change` label confirms an intended one) | `buf breaking --against ".git#branch=main"` |
| Typed-ID, TimeStatus and file layout rules | `uv run --project packages/proto/utils pytest packages/proto/utils/tests` |

Every message, field, enum, enum value, oneof, service and RPC needs a one-line `//` comment
saying what it is. The comment explains, it does not restate the name.
