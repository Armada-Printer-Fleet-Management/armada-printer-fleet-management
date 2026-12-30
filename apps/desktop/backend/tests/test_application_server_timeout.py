"""The lists the desktop keeps refreshing, asked of a server that accepts a request and never
answers it."""

import socket
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from core_domain.ddd import Unavailable
from core_domain.ids import FileId

from armada_infrastructure.application_server.client import ApplicationServerClient
from armada_infrastructure.application_server.connection import ApplicationServerConnection
from armada_infrastructure.application_server.file import ApplicationServerFiles
from armada_infrastructure.application_server.print_job import ApplicationServerPrintJobs
from armada_infrastructure.application_server.printer_queue import ApplicationServerPrinterQueues


@pytest.fixture
def silent_server() -> Iterator[ApplicationServerConnection]:
    with socket.create_server(("127.0.0.1", 0)) as server:
        port = server.getsockname()[1]
        yield ApplicationServerConnection(f"http://127.0.0.1:{port}", Path("settings.json"))


def _queues(server: ApplicationServerConnection) -> object:
    return ApplicationServerPrinterQueues(server).page(10, "")


def _print_jobs(server: ApplicationServerConnection) -> object:
    return ApplicationServerPrintJobs(server).page(10, "")


def _files(server: ApplicationServerConnection) -> object:
    return ApplicationServerFiles(server).files([FileId.new()])


@pytest.mark.parametrize("load", [_queues, _print_jobs, _files])
def test_a_list_the_server_never_answers_is_given_up_as_unavailable(
    monkeypatch: pytest.MonkeyPatch,
    silent_server: ApplicationServerConnection,
    load: Callable[[ApplicationServerConnection], object],
) -> None:
    monkeypatch.setattr(ApplicationServerClient, "_LIST_TIMEOUT_MS", 200)

    with pytest.raises(Unavailable):
        load(silent_server)
