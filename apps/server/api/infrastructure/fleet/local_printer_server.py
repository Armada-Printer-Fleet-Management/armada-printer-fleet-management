# Stub: the printer server's common functions, run inside the application server over one printer
# adapter, until the application server reaches a separate printer server. It keeps everything in
# memory, including the result of each command ID. It moves no file bytes, because the simulator
# never reads them. Filling it in means a printer server client that implements
# PrinterInfrastructure over printer_server.v1, constructed in api/main.py.
from collections.abc import AsyncIterator, Callable, Generator, Iterable
from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime
from types import TracebackType
from typing import Self

from core_domain.ddd import EntityNotFound, InvalidPageToken, Page, RuleViolation, Unavailable
from core_domain.fleet import Printer, PrinterStatus
from core_domain.ids import CommandId, FileId, PrinterId, PrintJobId
from plugin_api.printer_server import (
    PrinterReport,
    PrinterServerPlugin,
    PrinterServerPluginError,
    PrinterState,
    UnknownPrinterError,
)

_DEPENDENCY = "printer server"

_STATUS = {
    PrinterState.IDLE: PrinterStatus.IDLE,
    PrinterState.BUSY: PrinterStatus.BUSY,
    PrinterState.PRINTING: PrinterStatus.PRINTING,
    PrinterState.PAUSED: PrinterStatus.PAUSED,
    PrinterState.FINISHED: PrinterStatus.FINISHED,
    PrinterState.ERROR: PrinterStatus.ERROR,
    PrinterState.OFFLINE: PrinterStatus.OFFLINE,
}
_HOLDS_A_JOB = (
    PrinterStatus.BUSY,
    PrinterStatus.PRINTING,
    PrinterStatus.PAUSED,
    PrinterStatus.FINISHED,
    PrinterStatus.ERROR,
)


def printer_key(printer_id: PrinterId) -> str:
    """The key the adapter knows this printer by."""
    return str(printer_id)


def starting_report(printer: Printer) -> PrinterReport:
    """A printer's state as an adapter report, for seeding simulated printers."""
    state = next(state for state, status in _STATUS.items() if status is printer.status)
    return PrinterReport(state, printer.updated_at, printer.progress_percent)


@contextmanager
def _plugin_errors(printer_id: PrinterId) -> Generator[None]:
    try:
        yield
    except UnknownPrinterError as error:
        raise EntityNotFound(printer_id) from error
    except PrinterServerPluginError as error:
        raise Unavailable(_DEPENDENCY) from error


async def _no_bytes() -> AsyncIterator[bytes]:
    return
    yield


class LocalPrinterServer:
    """PrinterInfrastructure over one printer adapter, in this process. Owns the adapter's
    lifetime."""

    def __init__(
        self,
        plugin: PrinterServerPlugin,
        printers: Iterable[Printer],
        clock: Callable[[], datetime],
    ) -> None:
        self._plugin = plugin
        self._clock = clock
        self._printers = {printer.id: replace(printer) for printer in printers}
        self._jobs = {
            printer.id: printer.print_job_id
            for printer in self._printers.values()
            if printer.print_job_id is not None
        }
        self._released: set[PrinterId] = set()
        self._cancelled: set[PrinterId] = set()
        self._results: dict[CommandId, Printer] = {}

    async def __aenter__(self) -> Self:
        await self._plugin.__aenter__()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        await self._plugin.__aexit__(exc_type, exc, tb)

    async def _observe(self, printer_id: PrinterId) -> Printer:
        if printer_id not in self._printers:
            raise EntityNotFound(printer_id)
        with _plugin_errors(printer_id):
            report = await self._plugin.fetch(printer_key(printer_id))
        status = _STATUS[report.state]
        progress = report.progress_percent
        # A cancelled job is let go once its printer has stopped, so it cannot show up again.
        if status is PrinterStatus.IDLE and printer_id in self._cancelled:
            self._cancelled.discard(printer_id)
            self._jobs.pop(printer_id, None)
        released = printer_id in self._released
        if released and status in (PrinterStatus.FINISHED, PrinterStatus.ERROR):
            status, progress = PrinterStatus.IDLE, None
        # A released printer can be busy, such as homing, but its old job is done with.
        holds_a_job = status in _HOLDS_A_JOB and not released
        return replace(
            self._printers[printer_id],
            status=status,
            progress_percent=progress,
            print_job_id=self._jobs.get(printer_id) if holds_a_job else None,
            updated_at=report.observed_at,
        )

    async def get(self, printer_id: PrinterId) -> Printer:
        return await self._observe(printer_id)

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        if page_token:
            raise InvalidPageToken()
        by_name = sorted(self._printers.values(), key=lambda printer: printer.name)
        return Page([await self._observe(printer.id) for printer in by_name])

    async def dispatch(
        self,
        command_id: CommandId,
        printer_id: PrinterId,
        print_job_id: PrintJobId,
        file_id: FileId,
    ) -> Printer:
        if command_id in self._results:
            return replace(self._results[command_id])
        if printer_id not in self._printers:
            raise EntityNotFound(printer_id)
        key, filename = printer_key(printer_id), str(file_id)
        with _plugin_errors(printer_id):
            await self._plugin.upload(key, filename, _no_bytes())
            await self._plugin.start(key, filename)
        self._jobs[printer_id] = print_job_id
        self._released.discard(printer_id)
        self._cancelled.discard(printer_id)
        return self._record(command_id, await self._observe(printer_id))

    async def cancel(
        self, command_id: CommandId, printer_id: PrinterId, print_job_id: PrintJobId
    ) -> Printer:
        if command_id in self._results:
            return replace(self._results[command_id])
        if (await self._observe(printer_id)).print_job_id != print_job_id:
            raise RuleViolation("The printer is not holding this print job")
        with _plugin_errors(printer_id):
            await self._plugin.cancel(printer_key(printer_id))
        self._cancelled.add(printer_id)
        return self._record(command_id, await self._observe(printer_id))

    async def release(self, command_id: CommandId, printer_id: PrinterId) -> Printer:
        """Kept as this stand-in's own record, since what release does on a printer is open."""
        if command_id in self._results:
            return replace(self._results[command_id])
        if printer_id not in self._printers:
            raise EntityNotFound(printer_id)
        self._released.add(printer_id)
        return self._record(command_id, await self._observe(printer_id))

    def _record(self, command_id: CommandId, printer: Printer) -> Printer:
        self._results[command_id] = replace(printer)
        return printer
