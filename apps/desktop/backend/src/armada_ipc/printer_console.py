"""The development printer console: each printer command run by hand on one printer, reached
directly rather than through the printer server. The frontend shows it only with dev tools on."""

from collections.abc import Callable
from pathlib import Path

from core_domain.fleet import PrinterStatus
from google.protobuf.empty_pb2 import Empty
from google.protobuf.timestamp_pb2 import Timestamp
from proto_utils.gen.desktop.v1.printer_console_pb2 import (
    ConnectPrinterConsoleRequest,
    ConnectPrinterConsoleResponse,
    PlayPrinterConsoleSoundRequest,
    PrinterConsoleDiagnostic,
    PrinterConsoleDiagnostics,
    PrinterConsoleFeatures,
    PrinterConsoleModels,
    PrinterConsoleSound,
    PrinterConsoleStatus,
    PrinterConsoleUpload,
    StartPrinterConsolePrintRequest,
)

from armada_domains.printer_console.entities import Sound
from armada_domains.printer_console.service import PrinterConsoleService
from armada_ipc._base import IpcModule, proto_call, proto_response

type ChoosePrintFile = Callable[[], Path | None]
"""Asks the user for a print file to open. None means they cancelled."""

_SOUNDS = {
    PrinterConsoleSound.PRINTER_CONSOLE_SOUND_BEEP: Sound.BEEP,
    PrinterConsoleSound.PRINTER_CONSOLE_SOUND_TUNE: Sound.TUNE,
    PrinterConsoleSound.PRINTER_CONSOLE_SOUND_CONFIRM: Sound.CONFIRM,
    PrinterConsoleSound.PRINTER_CONSOLE_SOUND_ERROR: Sound.ERROR,
}


def _status_to_proto(status: PrinterStatus) -> str:
    """The fleet.v1.PrinterStatus value's name, which the message constructor accepts."""
    return f"PRINTER_STATUS_{status.name}"


class PrinterConsoleIpc(IpcModule):
    def __init__(self, console: PrinterConsoleService, choose_print_file: ChoosePrintFile) -> None:
        self._console = console
        self._choose_print_file = choose_print_file

    @proto_call(ConnectPrinterConsoleRequest)
    def connect(self, request: ConnectPrinterConsoleRequest) -> ConnectPrinterConsoleResponse:
        connection = self._console.connect(
            request.host, request.user, request.password, request.printer_model
        )
        return ConnectPrinterConsoleResponse(
            host=str(connection.login.host),
            printer_model=connection.login.printer_model,
            sound_error=connection.sound_error or "",
        )

    @proto_response
    def disconnect(self) -> Empty:
        self._console.disconnect()
        return Empty()

    @proto_response
    def status(self) -> PrinterConsoleStatus:
        reading = self._console.reading()
        observed_at = Timestamp()
        observed_at.FromDatetime(reading.observed_at)
        message = PrinterConsoleStatus(
            status=_status_to_proto(reading.status),
            filename=reading.filename or "",
            observed_at=observed_at,
        )
        if reading.progress_percent is not None:
            message.progress_percent = reading.progress_percent
        return message

    @proto_response
    def features(self) -> PrinterConsoleFeatures:
        features = self._console.features()
        return PrinterConsoleFeatures(pause=features.pause, camera=features.camera)

    @proto_response
    def diagnostics(self) -> PrinterConsoleDiagnostics:
        return PrinterConsoleDiagnostics(
            diagnostics=[
                PrinterConsoleDiagnostic(
                    title=each.title,
                    source=each.source,
                    content=each.content or "",
                    error=each.error or "",
                )
                for each in self._console.diagnostics()
            ]
        )

    @proto_response
    def upload(self) -> PrinterConsoleUpload:
        path = self._choose_print_file()
        if path is None:
            return PrinterConsoleUpload(cancelled=True)
        return PrinterConsoleUpload(filename=self._console.upload(path))

    @proto_call(StartPrinterConsolePrintRequest)
    def start(self, request: StartPrinterConsolePrintRequest) -> Empty:
        self._console.start(request.filename)
        return Empty()

    @proto_response
    def pause(self) -> Empty:
        self._console.pause()
        return Empty()

    @proto_response
    def resume(self) -> Empty:
        self._console.resume()
        return Empty()

    @proto_response
    def cancel(self) -> Empty:
        self._console.cancel()
        return Empty()

    @proto_response
    def printer_models(self) -> PrinterConsoleModels:
        return PrinterConsoleModels(printer_models=self._console.printer_models())

    @proto_call(PlayPrinterConsoleSoundRequest)
    def play_sound(self, request: PlayPrinterConsoleSoundRequest) -> Empty:
        if request.sound not in _SOUNDS:
            raise ValueError("sound must be set")
        self._console.play(_SOUNDS[request.sound])
        return Empty()
