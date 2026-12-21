"""The development printer console: one printer reached directly, outside the fleet, so a
developer can try each printer command by hand. Only the desktop has it."""

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum, auto
from ipaddress import AddressValueError, IPv4Address
from typing import Self

from core_domain.ddd import DomainError, InvalidValue
from core_domain.fleet import PrinterStatus


class PrinterConsoleError(DomainError):
    """The printer, or the way to it, refused or failed a command. The message says why."""


class NotConnected(PrinterConsoleError):
    def __init__(self) -> None:
        super().__init__("Connect to a printer first")


@dataclass(frozen=True)
class PrinterLogin:
    """Where the printer is and how to sign in to it."""

    host: IPv4Address
    user: str
    password: str = field(repr=False)
    # The model as the printer's firmware names it, which every sound file must carry.
    printer_model: str

    @classmethod
    def parse(cls, host: str, user: str, password: str, printer_model: str) -> Self:
        try:
            address = IPv4Address(host.strip())
        except AddressValueError as error:
            raise InvalidValue(
                f"{host.strip() or 'An empty address'} is not an IPv4 address, such as 192.168.1.50"
            ) from error
        if not user.strip():
            raise InvalidValue("Enter the printer's user")
        if not password:
            raise InvalidValue("Enter the printer's password")
        if not printer_model.strip():
            raise InvalidValue("Choose the printer's model")
        return cls(address, user.strip(), password, printer_model.strip())


@dataclass(frozen=True)
class Connection:
    """A connection just made. The confirmation sound is played on it, but a printer that cannot
    play one, such as while printing, is still connected."""

    login: PrinterLogin
    sound_error: str | None


@dataclass(frozen=True)
class PrinterReading:
    """The printer's status at one moment. It does not change until it is read again."""

    status: PrinterStatus
    observed_at: datetime
    progress_percent: int | None
    filename: str | None

    def can_play_sound(self) -> bool:
        """A sound is a print of its own, so it is only played when the printer holds no print and
        can never get in the way of one in progress. A finished printer still starts a new one."""
        return self.status in (PrinterStatus.IDLE, PrinterStatus.FINISHED)


@dataclass(frozen=True)
class PrinterConsoleFeatures:
    pause: bool
    camera: bool


@dataclass(frozen=True)
class Diagnostic:
    """One part of what the printer reports about itself: its reply, or why there is none."""

    title: str
    source: str
    content: str | None
    error: str | None


@dataclass(frozen=True)
class Note:
    """A tone on the printer's buzzer. 0 Hz is a rest."""

    frequency_hz: int
    duration_ms: int


class Sound(Enum):
    BEEP = auto()
    TUNE = auto()
    CONFIRM = auto()
    ERROR = auto()

    def notes(self) -> tuple[Note, ...]:
        return _SOUNDS[self]


_C5, _D5, _E5, _F5, _G5 = 523, 587, 659, 698, 784
_SOUNDS = {
    Sound.BEEP: (Note(1000, 300),),
    # The opening of Beethoven's "Ode to Joy", which is public domain.
    Sound.TUNE: tuple(
        Note(hz, ms)
        for hz, ms in (
            (_E5, 200),
            (_E5, 200),
            (_F5, 200),
            (_G5, 200),
            (_G5, 200),
            (_F5, 200),
            (_E5, 200),
            (_D5, 200),
            (_C5, 200),
            (_C5, 200),
            (_D5, 200),
            (_E5, 200),
            (_E5, 300),
            (_D5, 100),
            (_D5, 400),
        )
    ),
    Sound.CONFIRM: (Note(1047, 90), Note(1319, 90), Note(1568, 160)),
    Sound.ERROR: (Note(440, 180), Note(349, 180), Note(262, 350)),
}
