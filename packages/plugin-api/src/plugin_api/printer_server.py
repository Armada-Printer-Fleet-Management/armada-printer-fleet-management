from collections.abc import AsyncIterable
from dataclasses import dataclass
from datetime import datetime
from enum import Enum, auto
from types import TracebackType
from typing import Protocol, Self


class PrinterState(Enum):
    """What a printer is doing. Every adapter maps its printer's own states onto these."""

    IDLE = auto()
    # Doing something other than printing, such as homing or heating.
    BUSY = auto()
    PRINTING = auto()
    # Holding a print that is paused part way through.
    PAUSED = auto()
    FINISHED = auto()
    ERROR = auto()
    OFFLINE = auto()


@dataclass(frozen=True)
class PrinterReport:
    """One reading of a printer's status, as the adapter observed it."""

    state: PrinterState
    observed_at: datetime
    progress_percent: int | None = None
    filename: str | None = None


@dataclass(frozen=True)
class PrinterFeatures:
    """The optional features a printer supports. A printer without one still prints."""

    pause: bool = False
    camera: bool = False


class PrinterServerPlugin(Protocol):
    """
    An adapter for one way of reaching printers, such as PrusaLink or the simulator.

    One adapter covers every printer model its service supports. Differences between models are
    reported by capabilities(), not by separate adapters.

    The printer server calls it to upload, start, pause, resume, cancel, read status and report
    capabilities.
    Config chooses an adapter for each printer, so one site can mix real and simulated printers.

    A printer key is a non-empty string from config. The adapter treats it as an opaque name.

    The adapter never sees a command ID. The printer server's command log is what stops a retried
    command from running twice, so the adapter does exactly what it is asked, every time.

    Any error with the adapter or the printer raises a PrinterServerPluginError. An unknown
    printer key raises an UnknownPrinterError.

    An adapter is opened with `async with` before use and closed when that block exits.
    """

    async def __aenter__(self) -> Self: ...

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None: ...

    async def upload(self, printer_key: str, filename: str, chunks: AsyncIterable[bytes]) -> None:
        """
        Put a file on the printer, ready to start.

        A file with the same name on the printer is replaced. The caller has already checked the
        file's size and SHA-256.
        """
        ...

    async def start(self, printer_key: str, filename: str) -> None:
        """Start printing a file already uploaded to the printer."""
        ...

    async def pause(self, printer_key: str) -> None:
        """
        Ask the printer to pause its active print.

        This returns once the printer has the request. The print is only paused once a later
        status reading shows PAUSED. A printer that is not printing, or that does not support
        pausing, raises a PrinterServerPluginError.
        """
        ...

    async def resume(self, printer_key: str) -> None:
        """
        Ask the printer to carry on with its paused print.

        This returns once the printer has the request. A printer that is not paused raises a
        PrinterServerPluginError.
        """
        ...

    async def cancel(self, printer_key: str) -> None:
        """
        Ask the printer to stop its active print, whether printing or paused.

        This returns once the printer has the request. The print is only cancelled once a later
        status reading shows the printer has stopped.
        """
        ...

    async def fetch(self, printer_key: str) -> PrinterReport:
        """
        Read the printer's status now.

        A printer that cannot be reached is reported as OFFLINE, not raised as an error.
        """
        ...

    async def capabilities(self, printer_key: str) -> PrinterFeatures:
        """The optional features this printer supports."""
        ...

    async def health_check(self) -> None:
        """
        Check the adapter itself is usable.

        Raises PrinterServerPluginError if it is not. One printer being offline is not a failure.
        """
        ...


class PrinterServerPluginError(Exception):
    """An error with the adapter or the printer it talks to."""


class UnknownPrinterError(PrinterServerPluginError):
    """The adapter has no printer with this key."""
