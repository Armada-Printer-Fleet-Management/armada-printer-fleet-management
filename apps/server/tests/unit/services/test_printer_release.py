from dataclasses import dataclass, replace
from datetime import timedelta

from core_domain.ids import PrinterId, PrintJobId
from fastapi.testclient import TestClient

from api.common.authentication import Role
from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import (
    STUB_APPROVED_JOB_ID,
    STUB_FINISHED_PRINTER_ID,
    STUB_IDLE_PRINTER_ID,
    STUB_STAFF_ID,
    stub_printers,
)
from api.infrastructure.fleet.simulated_printer_server_plugin import STEP
from api.services.printer_poller import PrinterPoller
from api.services.request_user import RequestUser
from tests.fake_app import FakeApp, fake_services, on_app_loop
from tests.printers import simulated_printer_server
from tests.rpc import Json, id_json, post
from tests.samples import Clock

_PRINTERS = f"{API_PREFIX}/server.v1.PrinterService"
_PRINT_JOBS = f"{API_PREFIX}/server.v1.PrintJobService"
_STAFF = RequestUser(STUB_STAFF_ID, frozenset({Role.STAFF}))


@dataclass
class Fleet:
    client: TestClient
    clock: Clock
    poller: PrinterPoller

    def poll(self) -> None:
        on_app_loop(self.client, self.poller.poll)

    def ready(self, printer_id: PrinterId, expect: int = 200) -> Json:
        body = {"printerId": id_json(printer_id), "ready": {}}
        return post(self.client, f"{_PRINTERS}/TransitionPrinter", body, expect)

    def printer(self, printer_id: PrinterId) -> Json:
        body = {"printerId": id_json(printer_id)}
        return post(self.client, f"{_PRINTERS}/GetPrinter", body)["printer"]

    def job_status(self) -> str:
        body = {"printJobId": id_json(STUB_APPROVED_JOB_ID)}
        return post(self.client, f"{_PRINT_JOBS}/GetPrintJob", body)["printJob"]["status"]

    def transition_job(self, action: Json) -> None:
        body = {"printJobId": id_json(STUB_APPROVED_JOB_ID), **action}
        post(self.client, f"{_PRINT_JOBS}/TransitionPrintJob", body)


def printing_fleet(fake_app: FakeApp, *, faulty: bool = False) -> Fleet:
    """The approved job assigned to the idle printer and polled once, so it is Printing.
    Signed in as staff, who see the real status of every job."""
    clock = Clock()
    faulty_ids = [STUB_IDLE_PRINTER_ID] if faulty else []
    fakes = fake_services(
        clock=clock, printer_server=simulated_printer_server(stub_printers(), clock, faulty_ids)
    )
    poller = PrinterPoller(fakes.services.printers, fakes.services.print_jobs, timedelta(0))
    fleet = Fleet(fake_app(fakes, caller=_STAFF), clock, poller)
    fleet.transition_job({"assign": {"printerId": id_json(STUB_IDLE_PRINTER_ID)}})
    fleet.poll()
    return fleet


def test_ready_is_refused_while_a_finished_printers_job_is_still_printing(
    fake_app: FakeApp,
) -> None:
    fleet = printing_fleet(fake_app)
    fleet.clock.now += STEP * 4

    body = fleet.ready(STUB_IDLE_PRINTER_ID, 400)

    assert body["code"] == "failed_precondition"
    assert "Mark the job finished or failed" in body["message"]


def test_ready_is_refused_while_an_errored_printers_job_is_still_printing(
    fake_app: FakeApp,
) -> None:
    fleet = printing_fleet(fake_app, faulty=True)
    fleet.clock.now += STEP * 4
    fleet.poll()
    assert fleet.printer(STUB_IDLE_PRINTER_ID)["status"] == "PRINTER_STATUS_ERROR"

    assert fleet.ready(STUB_IDLE_PRINTER_ID, 400)["code"] == "failed_precondition"


def test_a_refused_ready_leaves_the_printer_finished(fake_app: FakeApp) -> None:
    fleet = printing_fleet(fake_app)
    fleet.clock.now += STEP * 4

    fleet.ready(STUB_IDLE_PRINTER_ID, 400)

    assert fleet.printer(STUB_IDLE_PRINTER_ID)["status"] == "PRINTER_STATUS_FINISHED"


def test_ready_frees_an_errored_printer_once_staff_fail_its_job(fake_app: FakeApp) -> None:
    fleet = printing_fleet(fake_app, faulty=True)
    fleet.clock.now += STEP * 4
    fleet.poll()

    fleet.transition_job({"fail": {"reason": "Spaghetti at half way"}})

    assert fleet.ready(STUB_IDLE_PRINTER_ID)["printer"]["status"] == "PRINTER_STATUS_IDLE"


def test_ready_is_not_blocked_by_a_job_the_database_lacks(fake_app: FakeApp) -> None:
    printers = [
        replace(printer, print_job_id=PrintJobId.new())
        if printer.id == STUB_FINISHED_PRINTER_ID
        else printer
        for printer in stub_printers()
    ]
    clock = Clock()
    client = fake_app(
        fake_services(clock=clock, printer_server=simulated_printer_server(printers, clock))
    )
    body = {"printerId": id_json(STUB_FINISHED_PRINTER_ID), "ready": {}}

    printer = post(client, f"{_PRINTERS}/TransitionPrinter", body)["printer"]

    assert printer["status"] == "PRINTER_STATUS_IDLE"


def test_a_finished_print_is_polled_to_finished_and_then_released(fake_app: FakeApp) -> None:
    fleet = printing_fleet(fake_app)
    fleet.clock.now += STEP * 4
    fleet.poll()

    assert fleet.job_status() == "PRINT_JOB_STATUS_FINISHED"
    assert fleet.ready(STUB_IDLE_PRINTER_ID)["printer"]["status"] == "PRINTER_STATUS_IDLE"


def test_a_ready_sent_before_the_poll_is_refused_and_the_poll_still_finishes_the_job(
    fake_app: FakeApp,
) -> None:
    fleet = printing_fleet(fake_app)
    fleet.clock.now += STEP * 4

    fleet.ready(STUB_IDLE_PRINTER_ID, 400)
    fleet.poll()

    assert fleet.job_status() == "PRINT_JOB_STATUS_FINISHED"
    assert fleet.ready(STUB_IDLE_PRINTER_ID)["printer"]["status"] == "PRINTER_STATUS_IDLE"
