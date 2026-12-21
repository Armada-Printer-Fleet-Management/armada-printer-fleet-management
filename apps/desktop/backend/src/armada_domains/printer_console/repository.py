from abc import ABC, abstractmethod
from collections.abc import Sequence
from pathlib import Path

from armada_domains.printer_console.entities import (
    Diagnostic,
    Note,
    PrinterConsoleFeatures,
    PrinterLogin,
    PrinterReading,
)


class PrinterConsoleRepository(ABC):
    """
    The one printer the console is connected to, reached directly rather than through the printer
    server. Implementations live in armada_infrastructure.

    Unlike the other ports it extends no core_domain repository base: the console's printer is not
    a fleet entity and has no ID, only an address.

    Every call that talks to the printer raises NotConnected until a connection is made;
    disconnect() and printer_models() need none. A refusal or failure raises PrinterConsoleError.
    """

    @abstractmethod
    def connect(self, login: PrinterLogin) -> None:
        """Replaces any earlier connection. Raises if the printer does not answer or refuses the
        login."""

    @abstractmethod
    def disconnect(self) -> None:
        """Forgets the connection and its login. Does nothing when there is none."""

    @abstractmethod
    def reading(self) -> PrinterReading: ...

    @abstractmethod
    def features(self) -> PrinterConsoleFeatures: ...

    @abstractmethod
    def diagnostics(self) -> list[Diagnostic]: ...

    @abstractmethod
    def upload(self, path: Path) -> str:
        """Puts the file on the printer, replacing one of the same name. Returns its name there."""

    @abstractmethod
    def start(self, filename: str) -> None: ...

    @abstractmethod
    def pause(self) -> None: ...

    @abstractmethod
    def resume(self) -> None: ...

    @abstractmethod
    def cancel(self) -> None: ...

    @abstractmethod
    def play(self, notes: Sequence[Note]) -> None:
        """Plays on the connected printer, for the model it was connected as."""

    @abstractmethod
    def printer_models(self) -> list[str]:
        """The models known to work with play(). Needs no connection."""
