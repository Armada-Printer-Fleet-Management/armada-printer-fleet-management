"""The development printer console: its domain rules, and PrusaLinkPrinterConsole against a fake
PrusaLink served through httpx2.MockTransport, so no test reaches a real printer."""

from collections.abc import Callable, Iterator
from ipaddress import IPv4Address
from unittest.mock import create_autospec

import httpx2
import pytest
from core_domain.ddd import InvalidValue
from core_domain.fleet import PrinterStatus

from armada_domains.printer_console.entities import (
    NotConnected,
    PrinterConsoleError,
    PrinterLogin,
    Sound,
)
from armada_domains.printer_console.repository import PrinterConsoleRepository
from armada_domains.printer_console.service import PrinterConsoleService
from armada_infrastructure.prusalink.printer_console import PrusaLinkPrinterConsole

HOST = "192.0.2.10"
LOGIN = PrinterLogin(IPv4Address(HOST), "maker", "secret", "MK4S")
CHALLENGE = 'Digest realm="Printer API", nonce="abc123", qop="auth"'


class FakePrusaLink:
    """Just enough PrusaLink for the console: status, job, storage and info. A request without a
    digest login gets a 401 challenge. Set `refuse_login` to refuse every login, `unreachable` to
    fail every connection, and `info_status` to fail the info endpoint."""

    def __init__(self) -> None:
        self.state = "IDLE"
        self.job: dict[str, object] | None = None
        self.refuse_login = False
        self.unreachable = False
        self.info_status = 200

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        if self.unreachable:
            raise httpx2.ConnectError("no route to host", request=request)
        if self.refuse_login or "authorization" not in request.headers:
            return httpx2.Response(401, headers={"WWW-Authenticate": CHALLENGE})
        match request.url.path:
            case "/api/v1/status":
                status: dict[str, object] = {"printer": {"state": self.state}}
                if self.job is not None:
                    status["job"] = self.job
                return httpx2.Response(200, json=status)
            case "/api/v1/job":
                if self.job is None:
                    return httpx2.Response(204)
                return httpx2.Response(200, json={"file": {"display_name": "benchy.bgcode"}})
            case "/api/v1/info":
                return httpx2.Response(self.info_status, json={"serial": "test"})
            case "/api/v1/storage":
                return httpx2.Response(200, json={"storage_list": [{"path": "/usb"}]})
            case _:
                return httpx2.Response(200, json={"api": "2.0.0"})


@pytest.fixture
def fake() -> FakePrusaLink:
    return FakePrusaLink()


@pytest.fixture
def console(fake: FakePrusaLink) -> Iterator[PrusaLinkPrinterConsole]:
    console = PrusaLinkPrinterConsole(httpx2.MockTransport(fake.handle))
    yield console
    console.disconnect()


# Login parsing


def test_login_accepts_an_ipv4_address_with_spaces_around_it() -> None:
    login = PrinterLogin.parse("  192.168.1.50 ", " maker ", "secret", " MK4S ")

    assert login == PrinterLogin(IPv4Address("192.168.1.50"), "maker", "secret", "MK4S")


@pytest.mark.parametrize("host", ["printer.local", "::1", "", "  ", "192.168.1.300"])
def test_login_refuses_anything_but_an_ipv4_address(host: str) -> None:
    with pytest.raises(InvalidValue, match="not an IPv4 address"):
        PrinterLogin.parse(host, "maker", "secret", "MK4S")


def test_login_refuses_a_blank_user() -> None:
    with pytest.raises(InvalidValue, match="user"):
        PrinterLogin.parse(HOST, "  ", "secret", "MK4S")


def test_login_refuses_an_empty_password() -> None:
    with pytest.raises(InvalidValue, match="password"):
        PrinterLogin.parse(HOST, "maker", "", "MK4S")


def test_the_password_is_not_in_the_login_repr() -> None:
    assert "secret" not in repr(LOGIN)


# Service refusals


def test_start_with_a_blank_filename_is_refused_and_sends_nothing() -> None:
    repository = create_autospec(PrinterConsoleRepository, instance=True)

    with pytest.raises(InvalidValue):
        PrinterConsoleService(repository).start("   ")
    repository.start.assert_not_called()


def test_a_blank_model_is_refused_and_connects_to_nothing() -> None:
    repository = create_autospec(PrinterConsoleRepository, instance=True)

    with pytest.raises(InvalidValue, match="model"):
        PrinterConsoleService(repository).connect(HOST, "maker", "secret", " ")
    repository.connect.assert_not_called()


# Connect


def test_connect_to_a_reachable_printer(console: PrusaLinkPrinterConsole) -> None:
    console.connect(LOGIN)

    assert console.reading().status is PrinterStatus.IDLE


def test_an_unreachable_printer_is_refused_and_leaves_it_disconnected(
    console: PrusaLinkPrinterConsole, fake: FakePrusaLink
) -> None:
    fake.unreachable = True

    with pytest.raises(PrinterConsoleError, match="did not answer"):
        console.connect(LOGIN)
    with pytest.raises(NotConnected):
        console.reading()


def test_a_refused_login_is_refused_and_leaves_it_disconnected(
    console: PrusaLinkPrinterConsole, fake: FakePrusaLink
) -> None:
    fake.refuse_login = True

    with pytest.raises(PrinterConsoleError, match="refused the login"):
        console.connect(LOGIN)
    with pytest.raises(NotConnected):
        console.reading()


# Not connected

COMMANDS: dict[str, Callable[[PrusaLinkPrinterConsole], object]] = {
    "reading": lambda c: c.reading(),
    "features": lambda c: c.features(),
    "diagnostics": lambda c: c.diagnostics(),
    "start": lambda c: c.start("benchy.bgcode"),
    "pause": lambda c: c.pause(),
    "resume": lambda c: c.resume(),
    "cancel": lambda c: c.cancel(),
    "play": lambda c: c.play(Sound.BEEP.notes()),
}


@pytest.mark.parametrize("command", COMMANDS)
def test_every_command_needs_a_connection(console: PrusaLinkPrinterConsole, command: str) -> None:
    with pytest.raises(NotConnected):
        COMMANDS[command](console)


@pytest.mark.parametrize("command", COMMANDS)
def test_disconnect_forgets_the_connection(console: PrusaLinkPrinterConsole, command: str) -> None:
    console.connect(LOGIN)
    console.disconnect()

    with pytest.raises(NotConnected):
        COMMANDS[command](console)


# Mapping


def test_a_reading_maps_the_printer_state_progress_and_file(
    console: PrusaLinkPrinterConsole, fake: FakePrusaLink
) -> None:
    console.connect(LOGIN)
    fake.state = "PRINTING"
    fake.job = {"id": 7, "progress": 25}

    reading = console.reading()

    assert (reading.status, reading.progress_percent, reading.filename) == (
        PrinterStatus.PRINTING,
        25,
        "benchy.bgcode",
    )


def test_diagnostics_come_back_as_indented_json_or_an_error(
    console: PrusaLinkPrinterConsole, fake: FakePrusaLink
) -> None:
    console.connect(LOGIN)
    fake.info_status = 500

    diagnostics = {each.source: each for each in console.diagnostics()}

    assert diagnostics["/api/version"].content == '{\n  "api": "2.0.0"\n}'
    assert diagnostics["/api/version"].error is None
    assert diagnostics["/api/v1/info"].content is None
    assert diagnostics["/api/v1/info"].error is not None
    assert "500" in diagnostics["/api/v1/info"].error


def test_an_adapter_error_becomes_a_console_error_with_its_message(
    console: PrusaLinkPrinterConsole,
) -> None:
    console.connect(LOGIN)

    with pytest.raises(PrinterConsoleError, match=f"^{HOST} has no print to pause$"):
        console.pause()
