import pytest

from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import stub_printer_queues
from tests.callers import token_is_role
from tests.fake_app import FakeApp, fake_services

SERVICE = f"{API_PREFIX}/server.v1.PrinterQueueService"


@pytest.mark.parametrize(
    ("token", "status"),
    [(None, 401), ("student", 403), ("staff", 200)],
    ids=["signed out", "student", "staff"],
)
@pytest.mark.parametrize("method", ["ListPrinterQueues", "GetPrinterQueue"])
def test_only_staff_read_queues_even_when_access_is_not_enforced(
    fake_app: FakeApp, token: str | None, status: int, method: str
) -> None:
    client = fake_app(fake_services(), verify=token_is_role)
    if token:
        client.headers["Authorization"] = f"Bearer {token}"
    queue_id = {"value": str(stub_printer_queues()[0].id)}
    body = {"printerQueueId": queue_id} if method == "GetPrinterQueue" else {}

    assert client.post(f"{SERVICE}/{method}", json=body).status_code == status
