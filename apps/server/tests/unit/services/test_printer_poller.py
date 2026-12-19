import asyncio
from dataclasses import replace
from datetime import timedelta

import pytest
from core_domain.ddd import Page, RuleViolation
from core_domain.fleet import Printer, PrinterStatus
from core_domain.ids import FileId, PrinterId, PrintJobId
from core_domain.print_job import PrintJob, PrintJobStatus

from api.domains.fleet.service import PrinterService
from api.domains.print_job.service import PrintJobService
from api.infrastructure.dev_data import (
    STUB_APPROVED_FILE_ID,
    STUB_APPROVED_JOB_ID,
    STUB_FAULTY_PRINTER_ID,
    STUB_IDLE_PRINTER_ID,
    STUB_PRINTER_QUEUE_ID,
    STUB_STUDENT_ID,
    stub_print_jobs,
    stub_printers,
)
from api.infrastructure.fleet.local_printer_server import LocalPrinterServer
from api.infrastructure.fleet.printer_server_printers import PrinterServerPrinters
from api.infrastructure.fleet.simulated_printer_server_plugin import STEP
from api.infrastructure.print_job_memory import InMemoryPrintJobRepository
from api.services.printer_poller import PrinterPoller
from tests.printers import simulated_printer_server
from tests.samples import Clock


def simulated_printers(
    clock: Clock, faulty_printer_ids: list[PrinterId] | None = None
) -> PrinterService:
    server = simulated_printer_server(stub_printers(), clock, faulty_printer_ids or [])
    return PrinterService(PrinterServerPrinters(server), server, clock)


async def dispatch_approved_job() -> tuple[Clock, PrinterService, PrintJobService, PrinterPoller]:
    clock = Clock()
    printers = simulated_printers(clock)
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)
    poller = PrinterPoller(printers, print_jobs, timedelta(seconds=1))

    async def dispatch() -> bool:
        printer = await printers.dispatch(
            STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, STUB_APPROVED_FILE_ID
        )
        return printer.print_job_id == STUB_APPROVED_JOB_ID

    await print_jobs.assign(STUB_APPROVED_JOB_ID, STUB_IDLE_PRINTER_ID, dispatch)
    return clock, printers, print_jobs, poller


async def test_poll_moves_a_job_to_printing_once_its_printer_reports_it() -> None:
    _, _, print_jobs, poller = await dispatch_approved_job()

    await poller.poll()

    assert (await print_jobs.print_job(STUB_APPROVED_JOB_ID)).status is (PrintJobStatus.PRINTING)


async def test_a_printer_that_finishes_moves_its_job_to_finished_never_completed() -> None:
    clock, printers, print_jobs, poller = await dispatch_approved_job()
    await poller.poll()

    clock.now += STEP * 4
    await poller.poll()

    printer = await printers.get(STUB_IDLE_PRINTER_ID)
    assert (printer.status, printer.progress_percent) == (PrinterStatus.FINISHED, 100)
    # Only staff complete a job, after checking the print.
    assert (await print_jobs.print_job(STUB_APPROVED_JOB_ID)).status is (PrintJobStatus.FINISHED)


class PrintersReporting(PrinterServerPrinters):
    """Every printer that holds a job reports this status."""

    def __init__(self, server: LocalPrinterServer, status: PrinterStatus) -> None:
        super().__init__(server)
        self._status = status

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        page = await super().page(page_size, page_token)
        return Page(
            [
                replace(printer, status=self._status) if printer.print_job_id else printer
                for printer in page.items
            ],
            page.next_page_token,
        )


@pytest.mark.parametrize(
    ("printer_status", "job_status"),
    [
        (PrinterStatus.PAUSED, PrintJobStatus.PRINTING),
        (PrinterStatus.BUSY, PrintJobStatus.ASSIGNED),
    ],
)
async def test_a_paused_printer_has_started_its_job_and_a_busy_one_has_not(
    printer_status: PrinterStatus, job_status: PrintJobStatus
) -> None:
    clock = Clock()
    server = simulated_printer_server(stub_printers(), clock)
    printers = PrinterService(PrintersReporting(server, printer_status), server, clock)
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)

    async def dispatch() -> bool:
        printer = await printers.dispatch(
            STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, STUB_APPROVED_FILE_ID
        )
        return printer.print_job_id == STUB_APPROVED_JOB_ID

    await print_jobs.assign(STUB_APPROVED_JOB_ID, STUB_IDLE_PRINTER_ID, dispatch)
    await PrinterPoller(printers, print_jobs, timedelta(seconds=1)).poll()

    assert (await print_jobs.print_job(STUB_APPROVED_JOB_ID)).status is job_status


async def test_run_keeps_polling_after_an_unexpected_error(monkeypatch: pytest.MonkeyPatch) -> None:
    _, printers, print_jobs, _ = await dispatch_approved_job()
    poller = PrinterPoller(printers, print_jobs, timedelta(0))
    polls: list[None] = []

    async def poll() -> None:
        polls.append(None)
        if len(polls) == 1:
            raise RuntimeError("the printer server sent something unreadable")
        raise asyncio.CancelledError

    monkeypatch.setattr(poller, "poll", poll)
    with pytest.raises(asyncio.CancelledError):
        await poller.run()
    assert len(polls) == 2


async def test_a_printer_fault_leaves_the_job_for_staff_to_fail_before_ready_clears_it() -> None:
    clock = Clock()
    printers = simulated_printers(clock, [STUB_IDLE_PRINTER_ID])
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)
    poller = PrinterPoller(printers, print_jobs, timedelta(seconds=1))

    async def dispatch() -> bool:
        printer = await printers.dispatch(
            STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, STUB_APPROVED_FILE_ID
        )
        return printer.print_job_id == STUB_APPROVED_JOB_ID

    await print_jobs.assign(STUB_APPROVED_JOB_ID, STUB_IDLE_PRINTER_ID, dispatch)
    await poller.poll()
    clock.now += STEP * 4
    await poller.poll()

    faulted = await printers.get(STUB_IDLE_PRINTER_ID)
    assert (faulted.status, faulted.progress_percent) == (PrinterStatus.ERROR, 50)
    assert (await print_jobs.print_job(STUB_APPROVED_JOB_ID)).status is (PrintJobStatus.PRINTING)

    async def holds_printer(print_job_id: PrintJobId) -> bool:
        return (await print_jobs.print_job(print_job_id)).holds_printer()

    with pytest.raises(RuleViolation):
        await printers.release(STUB_IDLE_PRINTER_ID, holds_printer)
    await print_jobs.fail(STUB_APPROVED_JOB_ID, "Spaghetti at half way")
    assert (await printers.release(STUB_IDLE_PRINTER_ID, holds_printer)).status is (
        PrinterStatus.IDLE
    )


def printer_with_unknown_job(clock: Clock) -> Printer:
    """A printer reporting a job no repository holds. Its name sorts it ahead of the stub printers,
    so the poller reaches it first."""
    return Printer(
        PrinterId.new(),
        "Stub printer 0",
        "Unknown job printer",
        stub_printers()[0].capabilities,
        PrinterStatus.PRINTING,
        clock.now,
        clock.now,
        print_job_id=PrintJobId.new(),
        progress_percent=0,
    )


def printers_with_an_unknown_job(clock: Clock) -> PrinterService:
    server = simulated_printer_server([printer_with_unknown_job(clock), *stub_printers()], clock)
    return PrinterService(PrinterServerPrinters(server), server, clock)


async def test_poll_skips_a_printer_reporting_an_unknown_job() -> None:
    clock = Clock()
    printers = printers_with_an_unknown_job(clock)
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)

    await PrinterPoller(printers, print_jobs, timedelta(seconds=1)).poll()


async def test_an_unknown_job_does_not_stop_the_other_printers_being_applied() -> None:
    clock = Clock()
    printers = printers_with_an_unknown_job(clock)
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)

    async def dispatch() -> bool:
        printer = await printers.dispatch(
            STUB_IDLE_PRINTER_ID, STUB_APPROVED_JOB_ID, STUB_APPROVED_FILE_ID
        )
        return printer.print_job_id == STUB_APPROVED_JOB_ID

    await print_jobs.assign(STUB_APPROVED_JOB_ID, STUB_IDLE_PRINTER_ID, dispatch)
    await PrinterPoller(printers, print_jobs, timedelta(seconds=1)).poll()

    assert (await print_jobs.print_job(STUB_APPROVED_JOB_ID)).status is PrintJobStatus.PRINTING


class TwoPagePrinters(PrinterServerPrinters):
    """Serves the seeded printers as two pages, the first three by name and then the rest."""

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        by_name = (await super().page(0, "")).items
        return Page(by_name[3:]) if page_token else Page(by_name[:3], "next")


async def test_poll_reads_every_page_of_printers() -> None:
    clock = Clock()
    server = simulated_printer_server(stub_printers(), clock)
    printers = PrinterService(TwoPagePrinters(server), server, clock)
    repository = InMemoryPrintJobRepository(stub_print_jobs())
    second_job = PrintJob(
        PrintJobId.new(),
        STUB_STUDENT_ID,
        PrintJobStatus.APPROVED,
        clock.now,
        clock.now,
        "notes",
        printer_queue_id=STUB_PRINTER_QUEUE_ID,
    )
    await repository.save(second_job)
    print_jobs = PrintJobService(repository, clock)
    # Stub printer 1 is on the first page and stub printer 6 on the second.
    for job_id, printer_id in (
        (STUB_APPROVED_JOB_ID, STUB_IDLE_PRINTER_ID),
        (second_job.id, STUB_FAULTY_PRINTER_ID),
    ):

        async def dispatch(job_id: PrintJobId = job_id, printer_id: PrinterId = printer_id) -> bool:
            printer = await printers.dispatch(printer_id, job_id, FileId.new())
            return printer.print_job_id == job_id

        await print_jobs.assign(job_id, printer_id, dispatch)

    await PrinterPoller(printers, print_jobs, timedelta(seconds=1)).poll()

    for job_id in (STUB_APPROVED_JOB_ID, second_job.id):
        assert (await print_jobs.print_job(job_id)).status is PrintJobStatus.PRINTING
