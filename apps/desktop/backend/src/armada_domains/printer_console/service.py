from pathlib import Path

from core_domain.ddd import InvalidValue, Service

from armada_domains.printer_console.entities import (
    Connection,
    Diagnostic,
    PrinterConsoleError,
    PrinterConsoleFeatures,
    PrinterLogin,
    PrinterReading,
    Sound,
)
from armada_domains.printer_console.repository import PrinterConsoleRepository


class PrinterConsoleService(Service[PrinterConsoleRepository]):
    """Each printer command, run by hand on one printer. Nothing here runs on a timer."""

    def connect(self, host: str, user: str, password: str, printer_model: str) -> Connection:
        login = PrinterLogin.parse(host, user, password, printer_model)
        self._repository.connect(login)
        reading = self._repository.reading()
        if not reading.can_play_sound():
            return Connection(
                login, f"Skipped because the printer is {reading.status.name.lower()}"
            )
        try:
            self._repository.play(Sound.CONFIRM.notes())
        except PrinterConsoleError as error:
            return Connection(login, str(error))
        return Connection(login, None)

    def disconnect(self) -> None:
        self._repository.disconnect()

    def reading(self) -> PrinterReading:
        return self._repository.reading()

    def features(self) -> PrinterConsoleFeatures:
        return self._repository.features()

    def diagnostics(self) -> list[Diagnostic]:
        return self._repository.diagnostics()

    def upload(self, path: Path) -> str:
        return self._repository.upload(path)

    def start(self, filename: str) -> None:
        if not filename.strip():
            raise InvalidValue("Upload a file, or enter the name of one on the printer")
        self._repository.start(filename.strip())

    def pause(self) -> None:
        self._repository.pause()

    def resume(self) -> None:
        self._repository.resume()

    def cancel(self) -> None:
        self._repository.cancel()

    def printer_models(self) -> list[str]:
        return self._repository.printer_models()

    def play(self, sound: Sound) -> None:
        self._repository.play(sound.notes())
