# Stub: simulated printers behind the printer adapter port, so the app can dispatch and watch
# prints without real printers. A started print reports 25% more progress every 5 seconds and then
# FINISHED; a faulty printer reports ERROR at 50% instead. Filling it in means the full simulator,
# with its view and controls, built as a plugin package beside the PrusaLink adapter.
from collections.abc import AsyncIterable, Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from types import TracebackType
from typing import Self

from plugin_api.printer_server import (
    PrinterFeatures,
    PrinterReport,
    PrinterServerPluginError,
    PrinterState,
    UnknownPrinterError,
)

STEP = timedelta(seconds=5)
PERCENT_PER_STEP = 25
_CANNOT_START = (
    PrinterState.BUSY,
    PrinterState.PRINTING,
    PrinterState.PAUSED,
    PrinterState.OFFLINE,
)
FAULT_AT_PERCENT = 50


@dataclass
class _SimulatedPrinter:
    state: PrinterState
    progress_percent: int | None = None
    filename: str | None = None
    printing_since: datetime | None = None
    faulty: bool = False


class SimulatedPrinterServerPlugin:
    """Printers that print on a timer, each seeded from its starting report, by printer key."""

    def __init__(
        self,
        printers: Mapping[str, PrinterReport],
        clock: Callable[[], datetime],
        faulty_printer_keys: Iterable[str] = (),
    ) -> None:
        self._clock = clock
        started = clock()
        faulty = set(faulty_printer_keys)
        self._uploads: dict[str, set[str]] = {key: set() for key in printers}
        self._printers = {
            key: _SimulatedPrinter(
                report.state,
                report.progress_percent,
                report.filename,
                started if report.state is PrinterState.PRINTING else None,
                key in faulty,
            )
            for key, report in printers.items()
        }

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    def _printer(self, printer_key: str) -> _SimulatedPrinter:
        if printer_key not in self._printers:
            raise UnknownPrinterError(printer_key)
        return self._printers[printer_key]

    def _advance(self, printer: _SimulatedPrinter, now: datetime) -> None:
        if printer.printing_since is None:
            return
        progress = min(100, (now - printer.printing_since) // STEP * PERCENT_PER_STEP)
        if printer.faulty and progress >= FAULT_AT_PERCENT:
            printer.progress_percent = FAULT_AT_PERCENT
            printer.state = PrinterState.ERROR
            printer.printing_since = None
            return
        printer.progress_percent = progress
        if progress == 100:
            printer.state = PrinterState.FINISHED
            printer.printing_since = None

    async def upload(self, printer_key: str, filename: str, chunks: AsyncIterable[bytes]) -> None:
        printer = self._printer(printer_key)
        if printer.state is PrinterState.OFFLINE:
            raise PrinterServerPluginError(f"{printer_key} is offline")
        async for _ in chunks:
            pass
        self._uploads[printer_key].add(filename)

    async def start(self, printer_key: str, filename: str) -> None:
        """Starts from Idle, Finished or Error. A finished or failed print counts as cleared."""
        printer = self._printer(printer_key)
        now = self._clock()
        self._advance(printer, now)
        if printer.state in _CANNOT_START:
            raise PrinterServerPluginError(f"{printer_key} cannot start while {printer.state.name}")
        if filename not in self._uploads[printer_key]:
            raise PrinterServerPluginError(f"{filename} was not uploaded to {printer_key}")
        printer.state = PrinterState.PRINTING
        printer.progress_percent = 0
        printer.filename = filename
        printer.printing_since = now

    async def pause(self, printer_key: str) -> None:
        printer = self._printer(printer_key)
        self._advance(printer, self._clock())
        if printer.state is not PrinterState.PRINTING:
            raise PrinterServerPluginError(f"{printer_key} cannot pause while {printer.state.name}")
        printer.state = PrinterState.PAUSED
        printer.printing_since = None

    async def resume(self, printer_key: str) -> None:
        """Carries on from the last progress step the printer reported."""
        printer = self._printer(printer_key)
        if printer.state is not PrinterState.PAUSED:
            raise PrinterServerPluginError(
                f"{printer_key} cannot resume while {printer.state.name}"
            )
        steps_done = (printer.progress_percent or 0) // PERCENT_PER_STEP
        printer.state = PrinterState.PRINTING
        printer.printing_since = self._clock() - steps_done * STEP

    async def cancel(self, printer_key: str) -> None:
        printer = self._printer(printer_key)
        self._advance(printer, self._clock())
        if printer.state in (PrinterState.PRINTING, PrinterState.PAUSED):
            printer.state = PrinterState.IDLE
            printer.progress_percent = None
            printer.filename = None
            printer.printing_since = None

    async def fetch(self, printer_key: str) -> PrinterReport:
        printer = self._printer(printer_key)
        now = self._clock()
        self._advance(printer, now)
        return PrinterReport(printer.state, now, printer.progress_percent, printer.filename)

    async def capabilities(self, printer_key: str) -> PrinterFeatures:
        self._printer(printer_key)
        return PrinterFeatures(pause=True)

    async def health_check(self) -> None:
        return None
