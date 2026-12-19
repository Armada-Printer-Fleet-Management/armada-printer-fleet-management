"""Simulated printers for tests, wired the way api/main.py wires them."""

from collections.abc import Callable, Iterable
from datetime import datetime

from core_domain.fleet import Printer
from core_domain.ids import PrinterId

from api.infrastructure.fleet.local_printer_server import (
    LocalPrinterServer,
    printer_key,
    starting_report,
)
from api.infrastructure.fleet.simulated_printer_server_plugin import SimulatedPrinterServerPlugin


def simulated_printer_server(
    printers: Iterable[Printer],
    clock: Callable[[], datetime],
    faulty_printer_ids: Iterable[PrinterId] = (),
) -> LocalPrinterServer:
    """These printers, simulated behind the in-process printer server."""
    printers = list(printers)
    plugin = SimulatedPrinterServerPlugin(
        {printer_key(printer.id): starting_report(printer) for printer in printers},
        clock,
        [printer_key(printer_id) for printer_id in faulty_printer_ids],
    )
    return LocalPrinterServer(plugin, printers, clock)
