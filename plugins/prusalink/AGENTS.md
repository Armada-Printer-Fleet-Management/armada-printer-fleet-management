# Agent Instructions: `plugins/prusalink/`

The PrusaLink adapter for `plugin_api.printer_server.PrinterServerPlugin`. The root `AGENTS.md`
and `plugins/README.md` still apply in full. Picture: `docs/printer-server.html`.

- **Each printer's address, user and password come from config** as a `PrusaLinkPrinter` per
  printer key. Never put one in code, a test fixture that looks real, or a log line.
- **PrusaLink states map onto `PrinterState` in `_STATES`.** STOPPED is IDLE (a cancelled print
  frees the printer) and ATTENTION is ERROR (a person must act). A state not in the table is
  reported as ERROR. Change the table, not the callers.
- **An unreachable printer is OFFLINE from `fetch()`**; every other call raises
  `PrinterServerPluginError`. A refused login always raises, including from `fetch()`.
- **Uploads are read whole and signed with a fresh digest challenge first** (`_fresh_auth`).
  PrusaLink needs the length up front, and a refused login part way through a large body makes
  the printer close the connection. Keep both when changing `upload()`.
- **`diagnostics()` and `play_notes()` are not part of the port.** Only the desktop's
  development printer console calls them; the printer server must use the port alone.
- Tests run against `httpx2.MockTransport`; none reach a real printer.

| Task | Command |
| --- | --- |
| Deps | `uv sync --project plugins/prusalink` |
| Checks | `uv run ruff check .`, `uv run ruff format --check .`, `uv run pyright` (in this directory) |
| Tests | `uv run --directory plugins/prusalink pytest` |
