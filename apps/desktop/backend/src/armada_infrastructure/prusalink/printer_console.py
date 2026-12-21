import asyncio
import json
import logging
import threading
from collections.abc import AsyncIterator, Coroutine, Sequence
from pathlib import Path

import httpx2
from core_domain.fleet import PrinterStatus
from plugin_api.printer_server import PrinterServerPluginError, PrinterState
from prusalink import PRINTER_MODELS, PrusaLinkPrinter, PrusaLinkPrinterServerPlugin

from armada_domains.printer_console.entities import (
    Diagnostic,
    NotConnected,
    Note,
    PrinterConsoleError,
    PrinterConsoleFeatures,
    PrinterLogin,
    PrinterReading,
)
from armada_domains.printer_console.repository import PrinterConsoleRepository

logger = logging.getLogger(__name__)

_CHUNK_BYTES = 1 << 20


class _EventLoopThread:
    """An event loop of its own, because the adapter is async and IPC calls arrive on plain
    threads. One loop keeps the adapter's connections in one place."""

    def __init__(self) -> None:
        self._loop = asyncio.new_event_loop()
        threading.Thread(target=self._loop.run_forever, name="prusalink", daemon=True).start()

    def run[T](self, coroutine: Coroutine[object, object, T]) -> T:
        return asyncio.run_coroutine_threadsafe(coroutine, self._loop).result()


async def _chunks(path: Path) -> AsyncIterator[bytes]:
    with path.open("rb") as file:
        while chunk := file.read(_CHUNK_BYTES):
            yield chunk


class PrusaLinkPrinterConsole(PrinterConsoleRepository):
    """The printer console's one printer, reached over PrusaLink. The printer's address is its key
    in the adapter, so the adapter's messages name it."""

    def __init__(self, transport: httpx2.AsyncBaseTransport | None = None) -> None:
        self._transport = transport
        self._loop: _EventLoopThread | None = None
        self._plugin: PrusaLinkPrinterServerPlugin | None = None
        self._key = ""
        self._printer_model = ""

    def _run[T](self, coroutine: Coroutine[object, object, T]) -> T:
        if self._loop is None:
            self._loop = _EventLoopThread()
        try:
            return self._loop.run(coroutine)
        except PrinterServerPluginError as error:
            raise PrinterConsoleError(str(error)) from error

    def _connected(self) -> tuple[PrusaLinkPrinterServerPlugin, str]:
        if self._plugin is None:
            raise NotConnected()
        return self._plugin, self._key

    def connect(self, login: PrinterLogin) -> None:
        self.disconnect()
        key = str(login.host)
        plugin = PrusaLinkPrinterServerPlugin(
            {key: PrusaLinkPrinter(key, login.user, login.password)}, transport=self._transport
        )
        self._run(plugin.__aenter__())
        try:
            report = self._run(plugin.fetch(key))
        except BaseException:
            self._run(plugin.__aexit__(None, None, None))
            raise
        if report.state is PrinterState.OFFLINE:
            self._run(plugin.__aexit__(None, None, None))
            raise PrinterConsoleError(f"{key} did not answer. Is it on and on this network?")
        self._plugin, self._key, self._printer_model = plugin, key, login.printer_model
        logger.info("Printer console connected")

    def disconnect(self) -> None:
        plugin, self._plugin, self._key, self._printer_model = self._plugin, None, "", ""
        if plugin is not None:
            self._run(plugin.__aexit__(None, None, None))
            logger.info("Printer console disconnected")

    def reading(self) -> PrinterReading:
        plugin, key = self._connected()
        report = self._run(plugin.fetch(key))
        return PrinterReading(
            PrinterStatus[report.state.name],
            report.observed_at,
            report.progress_percent,
            report.filename,
        )

    def features(self) -> PrinterConsoleFeatures:
        plugin, key = self._connected()
        features = self._run(plugin.capabilities(key))
        return PrinterConsoleFeatures(pause=features.pause, camera=features.camera)

    def diagnostics(self) -> list[Diagnostic]:
        plugin, key = self._connected()
        return [
            Diagnostic(
                each.title,
                each.path,
                None if each.error else json.dumps(each.body, indent=2, ensure_ascii=False),
                each.error,
            )
            for each in self._run(plugin.diagnostics(key))
        ]

    def upload(self, path: Path) -> str:
        plugin, key = self._connected()
        try:
            self._run(plugin.upload(key, path.name, _chunks(path)))
        except OSError as error:
            raise PrinterConsoleError(f"Could not read {path.name}: {error.strerror}") from error
        logger.info("Printer console uploaded a file", extra={"bytes": path.stat().st_size})
        return path.name

    def start(self, filename: str) -> None:
        plugin, key = self._connected()
        self._run(plugin.start(key, filename))

    def pause(self) -> None:
        plugin, key = self._connected()
        self._run(plugin.pause(key))

    def resume(self) -> None:
        plugin, key = self._connected()
        self._run(plugin.resume(key))

    def cancel(self) -> None:
        plugin, key = self._connected()
        self._run(plugin.cancel(key))

    def play(self, notes: Sequence[Note]) -> None:
        plugin, key = self._connected()
        tones = [(note.frequency_hz, note.duration_ms) for note in notes]
        self._run(plugin.play_notes(key, tones, self._printer_model))

    def printer_models(self) -> list[str]:
        return list(PRINTER_MODELS)
