from collections.abc import AsyncIterator, Awaitable, Callable

import pytest
from plugin_api.printer_server import (
    PrinterReport,
    PrinterServerPluginError,
    PrinterState,
    UnknownPrinterError,
)

from api.infrastructure.fleet.simulated_printer_server_plugin import (
    PERCENT_PER_STEP,
    STEP,
    SimulatedPrinterServerPlugin,
)
from tests.samples import NOW, Clock

IDLE = "idle"
OFFLINE = "offline"


async def chunks() -> AsyncIterator[bytes]:
    yield b"G28"


def printers(clock: Clock) -> SimulatedPrinterServerPlugin:
    return SimulatedPrinterServerPlugin(
        {
            IDLE: PrinterReport(PrinterState.IDLE, NOW),
            OFFLINE: PrinterReport(PrinterState.OFFLINE, NOW),
        },
        clock,
    )


async def test_start_needs_the_file_to_be_uploaded_first() -> None:
    plugin = printers(Clock())
    await plugin.upload(IDLE, "other.gcode", chunks())

    with pytest.raises(PrinterServerPluginError):
        await plugin.start(IDLE, "benchy.gcode")

    assert (await plugin.fetch(IDLE)).state is PrinterState.IDLE


type PluginCall = Callable[[SimulatedPrinterServerPlugin], Awaitable[object]]

UNKNOWN_KEY_CALLS: dict[str, PluginCall] = {
    "upload": lambda plugin: plugin.upload("unknown", "benchy.gcode", chunks()),
    "start": lambda plugin: plugin.start("unknown", "benchy.gcode"),
    "pause": lambda plugin: plugin.pause("unknown"),
    "resume": lambda plugin: plugin.resume("unknown"),
    "cancel": lambda plugin: plugin.cancel("unknown"),
    "fetch": lambda plugin: plugin.fetch("unknown"),
    "capabilities": lambda plugin: plugin.capabilities("unknown"),
}


@pytest.mark.parametrize("call", UNKNOWN_KEY_CALLS.values(), ids=UNKNOWN_KEY_CALLS.keys())
async def test_every_call_refuses_an_unknown_printer_key(
    call: PluginCall,
) -> None:
    with pytest.raises(UnknownPrinterError):
        await call(printers(Clock()))


async def test_an_offline_printer_refuses_an_upload() -> None:
    with pytest.raises(PrinterServerPluginError):
        await printers(Clock()).upload(OFFLINE, "benchy.gcode", chunks())


async def test_an_offline_printer_refuses_to_start() -> None:
    with pytest.raises(PrinterServerPluginError):
        await printers(Clock()).start(OFFLINE, "benchy.gcode")


async def test_cancel_during_a_print_returns_the_printer_to_idle() -> None:
    clock = Clock()
    plugin = printers(clock)
    await plugin.upload(IDLE, "benchy.gcode", chunks())
    await plugin.start(IDLE, "benchy.gcode")
    clock.now += STEP

    await plugin.cancel(IDLE)

    assert await plugin.fetch(IDLE) == PrinterReport(PrinterState.IDLE, clock.now)


async def paused_at_one_step(clock: Clock) -> SimulatedPrinterServerPlugin:
    plugin = printers(clock)
    await plugin.upload(IDLE, "benchy.gcode", chunks())
    await plugin.start(IDLE, "benchy.gcode")
    clock.now += STEP
    await plugin.pause(IDLE)
    return plugin


async def test_a_paused_print_holds_its_progress() -> None:
    clock = Clock()
    plugin = await paused_at_one_step(clock)

    clock.now += STEP * 10

    report = await plugin.fetch(IDLE)
    assert (report.state, report.progress_percent) == (PrinterState.PAUSED, PERCENT_PER_STEP)


async def test_a_resumed_print_carries_on_and_finishes() -> None:
    clock = Clock()
    plugin = await paused_at_one_step(clock)
    clock.now += STEP * 10

    await plugin.resume(IDLE)

    report = await plugin.fetch(IDLE)
    assert (report.state, report.progress_percent) == (PrinterState.PRINTING, PERCENT_PER_STEP)
    clock.now += STEP * 3
    report = await plugin.fetch(IDLE)
    assert (report.state, report.progress_percent) == (PrinterState.FINISHED, 100)


async def test_pause_refuses_a_printer_that_is_not_printing() -> None:
    with pytest.raises(PrinterServerPluginError):
        await printers(Clock()).pause(IDLE)


async def test_resume_refuses_a_printer_that_is_not_paused() -> None:
    with pytest.raises(PrinterServerPluginError):
        await printers(Clock()).resume(IDLE)


async def test_cancel_while_paused_returns_the_printer_to_idle() -> None:
    clock = Clock()
    plugin = await paused_at_one_step(clock)

    await plugin.cancel(IDLE)

    assert await plugin.fetch(IDLE) == PrinterReport(PrinterState.IDLE, clock.now)
