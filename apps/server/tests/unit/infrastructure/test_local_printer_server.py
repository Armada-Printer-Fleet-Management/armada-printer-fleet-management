from dataclasses import replace

import pytest
from core_domain.ddd import EntityNotFound, RuleViolation, Unavailable
from core_domain.fleet import PrinterStatus
from core_domain.ids import CommandId, FileId, PrinterId, PrintJobId
from plugin_api.printer_server import PrinterReport, PrinterServerPluginError, PrinterState

from api.infrastructure.dev_data import (
    STUB_APPROVED_JOB_ID,
    STUB_FINISHED_PRINTER_ID,
    STUB_IDLE_PRINTER_ID,
    STUB_PRINTING_JOB_ID,
    STUB_PRINTING_PRINTER_ID,
    stub_printers,
)
from api.infrastructure.fleet.local_printer_server import (
    LocalPrinterServer,
    printer_key,
    starting_report,
)
from api.infrastructure.fleet.simulated_printer_server_plugin import (
    STEP,
    SimulatedPrinterServerPlugin,
)
from tests.samples import Clock


class CountingPrinters(SimulatedPrinterServerPlugin):
    """The simulated printers, counting the commands that reach them. Setting reported_state makes
    every printer report that state."""

    def __init__(self, clock: Clock) -> None:
        super().__init__(
            {printer_key(printer.id): starting_report(printer) for printer in stub_printers()},
            clock,
        )
        self.starts: list[str] = []
        self.cancels: list[str] = []
        self.refuse_next_start = False
        self.reported_state: PrinterState | None = None

    async def fetch(self, printer_key: str) -> PrinterReport:
        report = await super().fetch(printer_key)
        return replace(report, state=self.reported_state or report.state)

    async def start(self, printer_key: str, filename: str) -> None:
        self.starts.append(printer_key)
        if self.refuse_next_start:
            self.refuse_next_start = False
            raise PrinterServerPluginError("the printer did not answer")
        await super().start(printer_key, filename)

    async def cancel(self, printer_key: str) -> None:
        self.cancels.append(printer_key)
        await super().cancel(printer_key)


def printer_server() -> tuple[Clock, CountingPrinters, LocalPrinterServer]:
    clock = Clock()
    plugin = CountingPrinters(clock)
    return clock, plugin, LocalPrinterServer(plugin, stub_printers(), clock)


async def test_a_retried_dispatch_returns_the_first_result_and_starts_once() -> None:
    _, plugin, server = printer_server()
    command_id = CommandId.new()

    first = await server.dispatch(
        command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new()
    )
    retried = await server.dispatch(
        command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new()
    )

    assert retried == first
    assert (retried.status, retried.progress_percent) == (PrinterStatus.PRINTING, 0)
    assert plugin.starts == [printer_key(STUB_IDLE_PRINTER_ID)]


async def test_a_retry_after_the_print_moved_on_returns_the_recorded_result() -> None:
    clock, _, server = printer_server()
    command_id = CommandId.new()
    file_id = FileId.new()
    await server.dispatch(command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)

    clock.now += STEP * 2
    retried = await server.dispatch(command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)

    assert retried.progress_percent == 0
    assert (await server.get(STUB_IDLE_PRINTER_ID)).progress_percent == 50


async def test_a_new_command_id_is_a_new_action() -> None:
    _, plugin, server = printer_server()
    file_id = FileId.new()
    await server.dispatch(CommandId.new(), STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)

    with pytest.raises(Unavailable):
        await server.dispatch(CommandId.new(), STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)

    assert plugin.starts == [printer_key(STUB_IDLE_PRINTER_ID)] * 2


async def test_a_retried_cancel_returns_the_first_result_and_cancels_once() -> None:
    _, plugin, server = printer_server()
    command_id = CommandId.new()

    first = await server.cancel(command_id, STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)
    retried = await server.cancel(command_id, STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)

    assert retried == first
    assert plugin.cancels == [printer_key(STUB_PRINTING_PRINTER_ID)]


async def test_a_cancel_stops_the_job_the_printer_holds() -> None:
    _, plugin, server = printer_server()

    cancelled = await server.cancel(CommandId.new(), STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)

    assert (cancelled.status, cancelled.print_job_id) == (PrinterStatus.IDLE, None)
    assert plugin.cancels == [printer_key(STUB_PRINTING_PRINTER_ID)]


async def test_a_cancel_for_another_job_is_refused_and_the_print_carries_on() -> None:
    _, plugin, server = printer_server()

    with pytest.raises(RuleViolation):
        await server.cancel(CommandId.new(), STUB_PRINTING_PRINTER_ID, PrintJobId.new())

    printer = await server.get(STUB_PRINTING_PRINTER_ID)
    assert (printer.status, printer.print_job_id) == (PrinterStatus.PRINTING, STUB_PRINTING_JOB_ID)
    assert plugin.cancels == []


async def test_a_cancel_retried_after_the_next_job_starts_leaves_the_new_print_alone() -> None:
    _, plugin, server = printer_server()
    command_id = CommandId.new()
    first = await server.cancel(command_id, STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)
    await server.dispatch(
        CommandId.new(), STUB_PRINTING_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new()
    )

    retried = await server.cancel(command_id, STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)

    assert retried == first
    printer = await server.get(STUB_PRINTING_PRINTER_ID)
    assert (printer.status, printer.print_job_id) == (PrinterStatus.PRINTING, STUB_APPROVED_JOB_ID)
    assert plugin.cancels == [printer_key(STUB_PRINTING_PRINTER_ID)]


async def test_a_printer_busy_after_a_cancel_does_not_show_the_cancelled_job() -> None:
    _, plugin, server = printer_server()
    await server.cancel(CommandId.new(), STUB_PRINTING_PRINTER_ID, STUB_PRINTING_JOB_ID)

    plugin.reported_state = PrinterState.BUSY

    assert (await server.get(STUB_PRINTING_PRINTER_ID)).print_job_id is None


async def test_a_retried_release_returns_the_first_result_after_a_new_print() -> None:
    _, _, server = printer_server()
    command_id = CommandId.new()
    released = await server.release(command_id, STUB_FINISHED_PRINTER_ID)
    await server.dispatch(
        CommandId.new(), STUB_FINISHED_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new()
    )

    retried = await server.release(command_id, STUB_FINISHED_PRINTER_ID)

    assert retried == released
    assert retried.status is PrinterStatus.IDLE
    assert (await server.get(STUB_FINISHED_PRINTER_ID)).status is PrinterStatus.PRINTING


async def test_an_unknown_printer_in_the_adapter_is_not_found() -> None:
    clock = Clock()
    server = LocalPrinterServer(SimulatedPrinterServerPlugin({}, clock), stub_printers(), clock)

    with pytest.raises(EntityNotFound) as raised:
        await server.get(STUB_IDLE_PRINTER_ID)

    assert raised.value.entity_id == STUB_IDLE_PRINTER_ID


async def test_a_printer_the_server_does_not_hold_is_not_found() -> None:
    _, _, server = printer_server()
    unknown = PrinterId.new()

    with pytest.raises(EntityNotFound) as raised:
        await server.dispatch(CommandId.new(), unknown, STUB_APPROVED_JOB_ID, FileId.new())

    assert raised.value.entity_id == unknown


async def test_an_adapter_failure_is_unavailable_and_records_nothing() -> None:
    _, plugin, server = printer_server()
    plugin.refuse_next_start = True
    command_id = CommandId.new()
    file_id = FileId.new()

    with pytest.raises(Unavailable, match="printer server is unavailable"):
        await server.dispatch(command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)
    retried = await server.dispatch(command_id, STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, file_id)

    assert retried.status is PrinterStatus.PRINTING
    assert len(plugin.starts) == 2


@pytest.mark.parametrize("state", list(PrinterState))
async def test_every_adapter_state_becomes_the_matching_printer_status(state: PrinterState) -> None:
    _, plugin, server = printer_server()
    plugin.reported_state = state

    assert (await server.get(STUB_IDLE_PRINTER_ID)).status is PrinterStatus[state.name]


@pytest.mark.parametrize("state", [PrinterState.BUSY, PrinterState.PAUSED])
async def test_a_busy_or_paused_printer_keeps_its_dispatched_job(state: PrinterState) -> None:
    _, plugin, server = printer_server()
    plugin.reported_state = state

    printer = await server.dispatch(
        CommandId.new(), STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, FileId.new()
    )

    assert printer.print_job_id == STUB_APPROVED_JOB_ID
