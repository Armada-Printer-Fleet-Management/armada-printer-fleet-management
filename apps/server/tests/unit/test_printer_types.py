from datetime import UTC, datetime

from fastapi.testclient import TestClient
from proto_utils.gen.server.v1.printer_service_connect import PrinterServiceASGIApplication

from api.domains.fleet.service import PrinterService
from api.domains.print_job.service import PrintJobService
from api.infrastructure.dev_data import stub_print_jobs, stub_printers
from api.infrastructure.fleet.printer_server_printers import PrinterServerPrinters
from api.infrastructure.print_job_memory import InMemoryPrintJobRepository
from api.services.printer_service import PrinterServiceImplementation
from tests.printers import simulated_printer_server


def clock() -> datetime:
    return datetime.now(UTC)


def test_list_printer_types_returns_each_kind_of_printer_once() -> None:
    server = simulated_printer_server(stub_printers(), clock)
    printers = PrinterService(PrinterServerPrinters(server), server, clock)
    print_jobs = PrintJobService(InMemoryPrintJobRepository(stub_print_jobs()), clock)
    handler = PrinterServiceASGIApplication(PrinterServiceImplementation(printers, print_jobs))

    with TestClient(handler) as client:
        response = client.post("/server.v1.PrinterService/ListPrinterTypes", json={})

    assert response.status_code == 200, response.text
    printer_types = response.json()["printerTypes"]
    expected = sorted({printer.printer_type() for printer in stub_printers()})
    assert [each["model"] for each in printer_types] == [each.model for each in expected]
    # A type names no printer and shows no state.
    assert all(set(each) == {"model", "capabilities"} for each in printer_types)
