"""PrusaLinkPrinterServerPlugin against a fake PrusaLink served through httpx2.MockTransport, so
no test reaches a real printer."""

import asyncio
import json
from collections.abc import AsyncIterator, Callable, Coroutine
from datetime import UTC, datetime

import httpx2
import pytest
from plugin_api.printer_server import (
    PrinterReport,
    PrinterServerPluginError,
    PrinterState,
    UnknownPrinterError,
)

from prusalink import PrusaLinkPrinter, PrusaLinkPrinterServerPlugin

KEY = "printer-1"
HOST = "192.0.2.10"
NOW = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)

type Handler = Callable[[httpx2.Request], httpx2.Response]


class FakePrusaLink:
    """One printer's PrusaLink. A request without a digest login gets a 401 challenge, as the real
    one does, and so does a login signed with any nonce but the latest. Set `state`, `job` and
    `storage` to shape its replies, `refuse_login` to answer every login with 401, `nonce` to
    expire earlier logins, and `on` to answer a method and path differently."""

    def __init__(self) -> None:
        self.state = "IDLE"
        self.job: dict[str, object] | None = None
        self.job_file: dict[str, object] = {}
        self.storage: list[dict[str, object]] = [
            {"path": "/usb", "read_only": False, "available": True}
        ]
        self.refuse_login = False
        self.nonce = "abc123"
        self.on: dict[tuple[str, str], Handler] = {}
        self.requests: list[httpx2.Request] = []
        self.bodies: list[bytes] = []

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        request.read()
        self.requests.append(request)
        self.bodies.append(request.content)
        login = request.headers.get("authorization", "")
        if self.refuse_login or f'nonce="{self.nonce}"' not in login:
            challenge = f'Digest realm="Printer API", nonce="{self.nonce}", qop="auth"'
            return httpx2.Response(401, headers={"WWW-Authenticate": challenge})
        override = self.on.get((request.method, request.url.path))
        if override is not None:
            return override(request)
        return self._answer(request)

    def _answer(self, request: httpx2.Request) -> httpx2.Response:
        match request.method, request.url.path:
            case "GET", "/api/v1/status":
                status: dict[str, object] = {"printer": {"state": self.state}}
                if self.job is not None:
                    status["job"] = self.job
                return httpx2.Response(200, json=status)
            case "GET", "/api/v1/job":
                if self.job is None:
                    return httpx2.Response(204)
                return httpx2.Response(200, json={**self.job, "file": self.job_file})
            case "GET", "/api/v1/storage":
                return httpx2.Response(200, json={"storage_list": self.storage})
            case "GET", path if path in ("/api/version", "/api/v1/info"):
                return httpx2.Response(200, json={"from": path})
            case _:
                return httpx2.Response(204)

    def authorised(self) -> list[httpx2.Request]:
        """The requests that carried a login, in order."""
        return [r for r in self.requests if "authorization" in r.headers]


def run[T](coroutine: Coroutine[object, object, T]) -> T:
    return asyncio.run(coroutine)


def plugin_for(fake: FakePrusaLink | Handler) -> PrusaLinkPrinterServerPlugin:
    handler = fake.handle if isinstance(fake, FakePrusaLink) else fake
    return PrusaLinkPrinterServerPlugin(
        {KEY: PrusaLinkPrinter(HOST, "maker", "secret")},
        transport=httpx2.MockTransport(handler),
        clock=lambda: NOW,
    )


async def fetch(fake: FakePrusaLink) -> PrinterReport:
    async with plugin_for(fake) as plugin:
        return await plugin.fetch(KEY)


async def chunks(*parts: bytes) -> AsyncIterator[bytes]:
    for part in parts:
        yield part


# State mapping


@pytest.mark.parametrize(
    ("prusalink_state", "expected"),
    [
        ("IDLE", PrinterState.IDLE),
        ("READY", PrinterState.IDLE),
        ("BUSY", PrinterState.BUSY),
        ("PRINTING", PrinterState.PRINTING),
        ("PAUSED", PrinterState.PAUSED),
        ("FINISHED", PrinterState.FINISHED),
        ("STOPPED", PrinterState.IDLE),
        ("ERROR", PrinterState.ERROR),
        ("ATTENTION", PrinterState.ERROR),
    ],
)
def test_each_prusalink_state_maps_as_decided(prusalink_state: str, expected: PrinterState) -> None:
    fake = FakePrusaLink()
    fake.state = prusalink_state
    assert run(fetch(fake)).state is expected


def test_an_unknown_state_reads_as_an_error_for_a_person_to_check() -> None:
    fake = FakePrusaLink()
    fake.state = "SOMETHING_NEW"
    assert run(fetch(fake)).state is PrinterState.ERROR


def test_a_print_reports_its_progress_filename_and_when_it_was_read() -> None:
    fake = FakePrusaLink()
    fake.state = "PRINTING"
    fake.job = {"id": 7, "progress": 41.6}
    fake.job_file = {"name": "BENCHY~1.BGC", "display_name": "benchy.bgcode"}

    assert run(fetch(fake)) == PrinterReport(PrinterState.PRINTING, NOW, 42, "benchy.bgcode")


def test_an_idle_printer_reports_no_progress_or_filename() -> None:
    assert run(fetch(FakePrusaLink())) == PrinterReport(PrinterState.IDLE, NOW, None, None)


# Offline and login


def test_a_printer_that_does_not_answer_is_offline() -> None:
    def unreachable(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("no route to host", request=request)

    async def scenario() -> PrinterReport:
        async with plugin_for(unreachable) as plugin:
            return await plugin.fetch(KEY)

    assert run(scenario()) == PrinterReport(PrinterState.OFFLINE, NOW)


def test_a_printer_that_drops_between_status_and_job_reads_is_offline() -> None:
    fake = FakePrusaLink()
    fake.state = "PRINTING"
    fake.job = {"id": 7, "progress": 40}

    def unreachable(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("no route to host", request=request)

    fake.on[("GET", "/api/v1/job")] = unreachable

    assert run(fetch(fake)) == PrinterReport(PrinterState.OFFLINE, NOW)


def test_a_refused_login_raises_in_plain_language() -> None:
    fake = FakePrusaLink()
    fake.refuse_login = True

    with pytest.raises(PrinterServerPluginError, match="refused the login"):
        run(fetch(fake))


def test_an_unknown_printer_key_raises() -> None:
    async def scenario() -> None:
        async with plugin_for(FakePrusaLink()) as plugin:
            await plugin.fetch("no-such-printer")

    with pytest.raises(UnknownPrinterError):
        run(scenario())


# Upload and start


def test_upload_puts_the_whole_file_on_writable_storage_without_printing_it() -> None:
    fake = FakePrusaLink()
    fake.storage = [
        {"path": "/local", "read_only": True, "available": True},
        {"path": "/usb", "read_only": False, "available": True},
    ]

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.upload(KEY, "benchy.bgcode", chunks(b"abc", b"def"))

    run(scenario())

    puts = [r for r in fake.requests if r.method == "PUT"]
    assert [r.url.path for r in puts] == ["/api/v1/files/usb/benchy.bgcode"]
    assert puts[0].content == b"abcdef"
    assert puts[0].headers["Overwrite"] == "?1"
    assert puts[0].headers["Print-After-Upload"] == "?0"


def test_upload_is_signed_on_its_first_try() -> None:
    fake = FakePrusaLink()

    def expire_logins_after_storage(request: httpx2.Request) -> httpx2.Response:
        response = fake._answer(request)  # pyright: ignore[reportPrivateUsage]
        fake.nonce = "rotated"
        return response

    # A login primed before the upload has expired, as one left over from an earlier call would.
    fake.on[("GET", "/api/v1/storage")] = expire_logins_after_storage

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.upload(KEY, "benchy.bgcode", chunks(b"abc"))

    run(scenario())

    puts = [r for r in fake.requests if r.method == "PUT"]
    assert len(puts) == 1, "a 401 on the upload itself would have made the client send it twice"
    assert "authorization" in puts[0].headers


def test_start_posts_the_uploaded_file() -> None:
    fake = FakePrusaLink()

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.start(KEY, "benchy.bgcode")

    run(scenario())

    posts = [r for r in fake.authorised() if r.method == "POST"]
    assert [r.url.path for r in posts] == ["/api/v1/files/usb/benchy.bgcode"]


def test_start_refused_with_409_raises() -> None:
    fake = FakePrusaLink()
    fake.on[("POST", "/api/v1/files/usb/benchy.bgcode")] = lambda _: httpx2.Response(409)

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.start(KEY, "benchy.bgcode")

    with pytest.raises(PrinterServerPluginError, match="state does not allow it"):
        run(scenario())


# Pause, resume, cancel and sounds


@pytest.mark.parametrize(
    ("command", "method", "path"),
    [
        ("pause", "PUT", "/api/v1/job/7/pause"),
        ("resume", "PUT", "/api/v1/job/7/resume"),
        ("cancel", "DELETE", "/api/v1/job/7"),
    ],
)
def test_job_commands_use_the_job_id_from_status(command: str, method: str, path: str) -> None:
    fake = FakePrusaLink()
    fake.state = "PRINTING"
    fake.job = {"id": 7}

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await getattr(plugin, command)(KEY)

    run(scenario())

    last = fake.authorised()[-1]
    assert (last.method, last.url.path) == (method, path)


@pytest.mark.parametrize("command", ["pause", "resume"])
def test_pause_and_resume_without_a_print_raise(command: str) -> None:
    async def scenario() -> None:
        async with plugin_for(FakePrusaLink()) as plugin:
            await getattr(plugin, command)(KEY)

    with pytest.raises(PrinterServerPluginError, match="no print"):
        run(scenario())


def test_cancel_without_a_print_does_nothing() -> None:
    fake = FakePrusaLink()

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.cancel(KEY)

    run(scenario())

    assert all(r.method == "GET" for r in fake.requests)


def test_a_sound_is_refused_unless_the_printer_is_idle() -> None:
    fake = FakePrusaLink()
    fake.state = "PRINTING"

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.play_notes(KEY, [(1000, 300)], "MK4S")

    with pytest.raises(PrinterServerPluginError, match="must be idle"):
        run(scenario())
    assert all(r.method == "GET" for r in fake.requests)


def test_a_model_name_that_could_break_the_file_is_refused() -> None:
    fake = FakePrusaLink()

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.play_notes(KEY, [(1000, 300)], 'MK4S"\nG28')

    with pytest.raises(PrinterServerPluginError, match="not a printer model"):
        run(scenario())
    assert fake.requests == []


def test_a_sound_prints_a_file_of_tones_with_the_model_header() -> None:
    fake = FakePrusaLink()

    async def scenario() -> None:
        async with plugin_for(fake) as plugin:
            await plugin.play_notes(KEY, [(1000, 300), (0, 100)], "COREONE")

    run(scenario())

    put = next(r for r in fake.authorised() if r.method == "PUT")
    assert put.headers["Print-After-Upload"] == "?1"
    assert put.content.decode().splitlines() == [
        'M862.3 P "COREONE" ; printer model check',
        "M862.5 P2 ; g-code level check",
        'M862.6 P"Input shaper" ; firmware feature check',
        "M300 S1000 P275",
        "M300 S0 P25",
        "M300 S0 P100",
    ]


def test_diagnostics_keep_going_when_one_endpoint_fails() -> None:
    fake = FakePrusaLink()
    fake.on[("GET", "/api/v1/info")] = lambda _: httpx2.Response(500)

    async def scenario() -> list[tuple[str, object, str | None]]:
        async with plugin_for(fake) as plugin:
            return [(d.path, d.body, d.error) for d in await plugin.diagnostics(KEY)]

    results = run(scenario())

    assert [path for path, _, _ in results] == [
        "/api/version",
        "/api/v1/info",
        "/api/v1/status",
        "/api/v1/job",
        "/api/v1/storage",
    ]
    assert results[0][1] == {"from": "/api/version"}
    assert results[1][2] is not None and "500" in results[1][2]
    assert json.dumps(results[2][1])
