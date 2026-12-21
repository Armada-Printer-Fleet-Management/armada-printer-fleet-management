import re
from collections.abc import AsyncIterable, Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from http import HTTPStatus
from types import TracebackType
from typing import Self, cast
from urllib.parse import quote

import httpx2
from plugin_api.printer_server import (
    PrinterFeatures,
    PrinterReport,
    PrinterServerPluginError,
    PrinterState,
    UnknownPrinterError,
)


class _PrusaLinkState(StrEnum):
    """The printer states PrusaLink reports, in its own words."""

    IDLE = "IDLE"
    READY = "READY"
    BUSY = "BUSY"
    PRINTING = "PRINTING"
    PAUSED = "PAUSED"
    FINISHED = "FINISHED"
    STOPPED = "STOPPED"
    ERROR = "ERROR"
    ATTENTION = "ATTENTION"


_STATES: Mapping[_PrusaLinkState, PrinterState] = {
    _PrusaLinkState.IDLE: PrinterState.IDLE,
    _PrusaLinkState.READY: PrinterState.IDLE,
    _PrusaLinkState.BUSY: PrinterState.BUSY,
    _PrusaLinkState.PRINTING: PrinterState.PRINTING,
    _PrusaLinkState.PAUSED: PrinterState.PAUSED,
    _PrusaLinkState.FINISHED: PrinterState.FINISHED,
    # A cancelled print leaves the printer free for the next one.
    _PrusaLinkState.STOPPED: PrinterState.IDLE,
    _PrusaLinkState.ERROR: PrinterState.ERROR,
    # The printer is waiting for a person, such as after a filament runout.
    _PrusaLinkState.ATTENTION: PrinterState.ERROR,
}
# The states in which PrusaLink starts a file it is sent.
_STARTABLE = frozenset(
    {_PrusaLinkState.IDLE, _PrusaLinkState.READY, _PrusaLinkState.FINISHED, _PrusaLinkState.STOPPED}
)
_DIAGNOSTICS = (
    ("Version", "/api/version"),
    ("Printer info", "/api/v1/info"),
    ("Live status", "/api/v1/status"),
    ("Current job", "/api/v1/job"),
    ("Storage", "/api/v1/storage"),
)
_SOUND_FILENAME = "armada-sound.gcode"
# Model names, as the firmware checks them, that play_notes() is known to work with. Tools offer
# the first as the default.
PRINTER_MODELS = ("MK4S", "COREONE", "XL")
_PRINTER_MODEL = re.compile(r"[A-Za-z0-9_.-]+")
_TIMEOUT = httpx2.Timeout(10.0, connect=3.0)
_UPLOAD_TIMEOUT = httpx2.Timeout(120.0, connect=3.0)
_OCTET_STREAM = "application/octet-stream"


@dataclass(frozen=True)
class PrusaLinkPrinter:
    """Where one printer's PrusaLink is and how to sign in to it. Comes from config."""

    host: str
    user: str
    password: str = field(repr=False)


@dataclass(frozen=True)
class PrusaLinkDiagnostic:
    """One PrusaLink endpoint's reply as the printer sent it, or why it could not be read."""

    title: str
    path: str
    body: object = None
    error: str | None = None


class _UnreachableError(PrinterServerPluginError):
    """The printer did not answer at all."""


def _member(value: object, name: str) -> object:
    """A JSON object's member, or None when value is not an object."""
    if isinstance(value, dict):
        return cast(dict[str, object], value).get(name)
    return None


def _items(value: object) -> list[object]:
    return cast(list[object], value) if isinstance(value, list) else []


def _number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


def _prusalink_state(status: object) -> _PrusaLinkState | None:
    state = _text(_member(_member(status, "printer"), "state"))
    try:
        return None if state is None else _PrusaLinkState(state.upper())
    except ValueError:
        return None


def _text(value: object) -> str | None:
    return value if isinstance(value, str) and value else None


class PrusaLinkPrinterServerPlugin:
    """
    Printers reached through PrusaLink, the HTTP API on Prusa's own firmware, by printer key.

    Besides the port, it offers diagnostics() and play_notes(), which only development tools use.
    """

    def __init__(
        self,
        printers: Mapping[str, PrusaLinkPrinter],
        *,
        transport: httpx2.AsyncBaseTransport | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._printers = dict(printers)
        self._transport = transport
        self._clock = clock
        self._client: httpx2.AsyncClient | None = None
        self._auth: dict[str, httpx2.DigestAuth] = {}

    async def __aenter__(self) -> Self:
        self._client = httpx2.AsyncClient(transport=self._transport, timeout=_TIMEOUT)
        self._auth = {
            key: httpx2.DigestAuth(printer.user, printer.password)
            for key, printer in self._printers.items()
        }
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        client, self._client = self._client, None
        self._auth = {}
        if client is not None:
            await client.aclose()

    def _http(self) -> httpx2.AsyncClient:
        if self._client is None:
            raise PrinterServerPluginError("The PrusaLink adapter is not open")
        return self._client

    def _printer(self, printer_key: str) -> PrusaLinkPrinter:
        if printer_key not in self._printers:
            raise UnknownPrinterError(printer_key)
        return self._printers[printer_key]

    async def _request(
        self,
        printer_key: str,
        method: str,
        path: str,
        *,
        content: bytes | None = None,
        headers: Mapping[str, str] | None = None,
        auth: httpx2.DigestAuth | None = None,
        timeout: httpx2.Timeout = _TIMEOUT,
    ) -> httpx2.Response:
        printer = self._printer(printer_key)
        client = self._http()
        try:
            response = await client.request(
                method,
                f"http://{printer.host}{path}",
                content=content,
                headers=headers,
                auth=auth or self._auth[printer_key],
                timeout=timeout,
            )
        except httpx2.TransportError as error:
            raise _UnreachableError(
                f"{printer_key} did not answer at {printer.host}. Is it on and on this network?"
            ) from error
        if response.status_code == HTTPStatus.UNAUTHORIZED:
            raise PrinterServerPluginError(
                f"{printer_key} refused the login. Check the user and password on the printer's "
                "PrusaLink settings screen."
            )
        if response.status_code == HTTPStatus.CONFLICT:
            raise PrinterServerPluginError(
                f"{printer_key} refused {method} {path}: its current state does not allow it."
            )
        if response.is_error:
            raise PrinterServerPluginError(
                f"{printer_key} answered {response.status_code} {response.reason_phrase} "
                f"to {method} {path}."
            )
        return response

    async def _json(self, printer_key: str, path: str) -> object:
        response = await self._request(printer_key, "GET", path)
        if response.status_code == HTTPStatus.NO_CONTENT or not response.content:
            return {}
        try:
            return cast(object, response.json())
        except ValueError as error:
            message = f"{printer_key} sent a reply that is not JSON"
            raise PrinterServerPluginError(message) from error

    async def _fresh_auth(self, printer_key: str) -> httpx2.DigestAuth:
        """Login signed with a challenge just fetched, so a large body is accepted on the first
        try. A refused login part way through an upload makes the printer close the connection."""
        printer = self._printer(printer_key)
        auth = httpx2.DigestAuth(printer.user, printer.password)
        await self._request(printer_key, "GET", "/api/v1/status", auth=auth)
        return auth

    async def _storage(self, printer_key: str) -> str:
        """The printer's writable storage, usually its USB drive."""
        storage = await self._json(printer_key, "/api/v1/storage")
        for each in _items(_member(storage, "storage_list")):
            path = _text(_member(each, "path"))
            writable = _member(each, "available") is not False and not _member(each, "read_only")
            if path and writable and path.strip("/"):
                return path.strip("/")
        return "usb"

    async def _file_path(self, printer_key: str, filename: str) -> str:
        storage = await self._storage(printer_key)
        return f"/api/v1/files/{quote(storage)}/{quote(filename, safe='')}"

    async def _job_id(self, printer_key: str) -> int | None:
        job_id = _member(_member(await self._json(printer_key, "/api/v1/status"), "job"), "id")
        return job_id if isinstance(job_id, int) and not isinstance(job_id, bool) else None

    async def upload(self, printer_key: str, filename: str, chunks: AsyncIterable[bytes]) -> None:
        # Read whole, because PrusaLink needs the length up front rather than a chunked body.
        body = b"".join([chunk async for chunk in chunks])
        path = await self._file_path(printer_key, filename)
        await self._request(
            printer_key,
            "PUT",
            path,
            content=body,
            headers={"Content-Type": _OCTET_STREAM, "Overwrite": "?1", "Print-After-Upload": "?0"},
            auth=await self._fresh_auth(printer_key),
            timeout=_UPLOAD_TIMEOUT,
        )

    async def start(self, printer_key: str, filename: str) -> None:
        await self._request(printer_key, "POST", await self._file_path(printer_key, filename))

    async def pause(self, printer_key: str) -> None:
        job_id = await self._job_id(printer_key)
        if job_id is None:
            raise PrinterServerPluginError(f"{printer_key} has no print to pause")
        await self._request(printer_key, "PUT", f"/api/v1/job/{job_id}/pause")

    async def resume(self, printer_key: str) -> None:
        job_id = await self._job_id(printer_key)
        if job_id is None:
            raise PrinterServerPluginError(f"{printer_key} has no print to resume")
        await self._request(printer_key, "PUT", f"/api/v1/job/{job_id}/resume")

    async def cancel(self, printer_key: str) -> None:
        """Does nothing when the printer has no print, as there is nothing to stop."""
        job_id = await self._job_id(printer_key)
        if job_id is not None:
            await self._request(printer_key, "DELETE", f"/api/v1/job/{job_id}")

    async def fetch(self, printer_key: str) -> PrinterReport:
        try:
            status = await self._json(printer_key, "/api/v1/status")
            observed_at = self._clock()
            job = _member(status, "job")
            current_job = (
                await self._json(printer_key, "/api/v1/job")
                if _member(job, "id") is not None
                else None
            )
        except _UnreachableError:
            return PrinterReport(PrinterState.OFFLINE, self._clock())
        known_state = _prusalink_state(status)
        # A state this adapter does not know is shown as an error, so a person looks at it.
        state = PrinterState.ERROR if known_state is None else _STATES[known_state]
        progress = _number(_member(job, "progress"))
        filename = None
        if current_job is not None:
            file = _member(current_job, "file")
            filename = _text(_member(file, "display_name")) or _text(_member(file, "name"))
        return PrinterReport(
            state, observed_at, None if progress is None else round(progress), filename
        )

    async def capabilities(self, printer_key: str) -> PrinterFeatures:
        self._printer(printer_key)
        return PrinterFeatures(pause=True)

    async def health_check(self) -> None:
        self._http()

    async def diagnostics(self, printer_key: str) -> list[PrusaLinkDiagnostic]:
        """Everything the printer reports about itself, one endpoint at a time."""
        self._printer(printer_key)
        results: list[PrusaLinkDiagnostic] = []
        for title, path in _DIAGNOSTICS:
            try:
                body = await self._json(printer_key, path)
                results.append(PrusaLinkDiagnostic(title, path, body))
            except PrinterServerPluginError as error:
                results.append(PrusaLinkDiagnostic(title, path, error=str(error)))
        return results

    async def play_notes(
        self, printer_key: str, notes: Sequence[tuple[int, int]], printer_model: str
    ) -> None:
        """
        Play (frequency in Hz, duration in ms) notes on the printer's buzzer. 0 Hz is a rest.

        PrusaLink cannot send G-code directly, so this prints a file of M300 commands. The printer
        must be ready to start a print. printer_model is the model the firmware expects, such as
        MK4S; any other makes it stop on a "G-code incompatibilities" screen.
        """
        if not _PRINTER_MODEL.fullmatch(printer_model):
            raise PrinterServerPluginError(f"{printer_model!r} is not a printer model name")
        status = await self._json(printer_key, "/api/v1/status")
        if _prusalink_state(status) not in _STARTABLE:
            state = _text(_member(_member(status, "printer"), "state")) or "UNKNOWN"
            raise PrinterServerPluginError(
                f"{printer_key} is {state}; it must be idle to play a sound"
            )
        await self._request(
            printer_key,
            "PUT",
            await self._file_path(printer_key, _SOUND_FILENAME),
            content=_sound_gcode(notes, printer_model),
            headers={"Content-Type": _OCTET_STREAM, "Overwrite": "?1", "Print-After-Upload": "?1"},
        )


def _sound_gcode(notes: Sequence[tuple[int, int]], printer_model: str) -> bytes:
    # The header PrusaSlicer writes. Without it the firmware stops to warn about the file.
    lines = [
        f'M862.3 P "{printer_model}" ; printer model check',
        "M862.5 P2 ; g-code level check",
        'M862.6 P"Input shaper" ; firmware feature check',
    ]
    for frequency_hz, duration_ms in notes:
        if frequency_hz:
            # A short rest after each note keeps repeated notes distinct.
            lines.append(f"M300 S{frequency_hz} P{max(duration_ms - 25, 10)}")
            lines.append("M300 S0 P25")
        else:
            lines.append(f"M300 S0 P{duration_ms}")
    return ("\n".join(lines) + "\n").encode()
