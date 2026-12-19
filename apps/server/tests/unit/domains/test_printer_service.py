from datetime import UTC, datetime

import pytest
from core_domain.ddd import Page, RuleViolation
from core_domain.fleet import Printer
from core_domain.ids import CommandId, FileId, PrinterId, PrintJobId

from api.domains.fleet.service import PAGE_SIZES, PrinterService
from api.infrastructure.dev_data import (
    STUB_APPROVED_JOB_ID,
    STUB_IDLE_PRINTER_ID,
    STUB_PRINTING_PRINTER_ID,
    STUB_SECOND_IDLE_PRINTER_ID,
    stub_printers,
)
from api.infrastructure.fleet.local_printer_server import (
    LocalPrinterServer,
    printer_key,
    starting_report,
)
from api.infrastructure.fleet.printer_server_printers import PrinterServerPrinters
from api.infrastructure.fleet.simulated_printer_server_plugin import SimulatedPrinterServerPlugin
from tests.printers import simulated_printer_server


def clock() -> datetime:
    return datetime.now(UTC)


class SizeRecordingPrinters(PrinterServerPrinters):
    """The simulated printers, which return every printer whatever size is asked for, noting
    the size each page was asked for."""

    def __init__(self) -> None:
        super().__init__(simulated_printer_server(stub_printers(), clock))
        self.requested_sizes: list[int] = []

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        self.requested_sizes.append(page_size)
        return await super().page(page_size, page_token)


@pytest.mark.parametrize(
    ("requested", "applied"),
    [(0, PAGE_SIZES.default), (2, 2), (PAGE_SIZES.maximum + 1, PAGE_SIZES.maximum)],
)
async def test_page_applies_the_default_and_the_cap(requested: int, applied: int) -> None:
    printers = SizeRecordingPrinters()
    printer_server = simulated_printer_server(stub_printers(), clock)

    await PrinterService(printers, printer_server, clock).page(requested, "")

    assert printers.requested_sizes == [applied]


class CommandRecordingPrinterServer(LocalPrinterServer):
    """The simulated printers, noting the command ID of every command sent to them."""

    def __init__(self) -> None:
        plugin = SimulatedPrinterServerPlugin(
            {printer_key(printer.id): starting_report(printer) for printer in stub_printers()},
            clock,
        )
        super().__init__(plugin, stub_printers(), clock)
        self.command_ids: list[CommandId] = []

    async def dispatch(
        self,
        command_id: CommandId,
        printer_id: PrinterId,
        print_job_id: PrintJobId,
        file_id: FileId,
    ) -> Printer:
        self.command_ids.append(command_id)
        return await super().dispatch(command_id, printer_id, print_job_id, file_id)

    async def release(self, command_id: CommandId, printer_id: PrinterId) -> Printer:
        self.command_ids.append(command_id)
        return await super().release(command_id, printer_id)


async def no_job_holds_it(print_job_id: PrintJobId) -> bool:
    return False


def recorded_service() -> tuple[CommandRecordingPrinterServer, PrinterService]:
    server = CommandRecordingPrinterServer()
    return server, PrinterService(PrinterServerPrinters(server), server, clock)


async def test_dispatch_to_a_busy_printer_is_refused_and_sends_nothing() -> None:
    server, printers = recorded_service()

    with pytest.raises(RuleViolation):
        await printers.dispatch(STUB_PRINTING_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new())

    assert server.command_ids == []


async def test_releasing_an_idle_printer_is_refused_and_sends_nothing() -> None:
    server, printers = recorded_service()

    with pytest.raises(RuleViolation):
        await printers.release(STUB_IDLE_PRINTER_ID, no_job_holds_it)

    assert server.command_ids == []


async def test_each_dispatch_call_sends_its_own_command_id() -> None:
    server, printers = recorded_service()

    await printers.dispatch(STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new())
    await printers.dispatch(STUB_SECOND_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new())

    assert len(set(server.command_ids)) == 2
