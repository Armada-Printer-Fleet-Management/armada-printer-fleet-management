import pytest
from core_domain.ids import UserId
from fastapi.testclient import TestClient

from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import STUB_ADMIN_ID, STUB_STAFF_ID, STUB_STUDENT_ID, stub_users
from api.infrastructure.user_memory import InMemoryUserRepository
from tests.fake_app import FakeApp, fake_services
from tests.fakes import MemoryFileStore
from tests.print_jobs import CONTENT, file_url, new_draft, upload_slot
from tests.sign_in import another_student, resolving_app, seeded_user, sign_in

UNKNOWN = f"{API_PREFIX}/files/00000000-0000-4000-8000-0000000000ff"


def test_an_uploaded_file_downloads_with_its_name_and_size(file_client: TestClient) -> None:
    slot = upload_slot(file_client, new_draft(file_client), "Part One.gcode")

    assert file_client.put(slot["uploadUrl"], content=CONTENT).status_code == 204
    response = file_client.get(file_url(slot))

    assert response.status_code == 200
    assert response.content == CONTENT
    assert response.headers["content-type"] == "application/octet-stream"
    assert response.headers["content-length"] == str(len(CONTENT))
    assert response.headers["content-disposition"] == (
        "attachment; filename*=UTF-8''Part%20One.gcode"
    )


def test_an_unknown_file_is_not_found(file_client: TestClient) -> None:
    assert file_client.get(UNKNOWN).status_code == 404


def test_a_malformed_id_is_rejected(file_client: TestClient) -> None:
    assert file_client.get(f"{API_PREFIX}/files/nope").status_code == 422


def test_a_store_outage_after_upload_is_unavailable(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    slot = upload_slot(file_client, new_draft(file_client))
    file_client.put(slot["uploadUrl"], content=CONTENT)
    store.healthy = False

    response = file_client.get(file_url(slot))

    assert response.status_code == 503
    assert "refused" not in response.text


def _students_upload(fake_app: FakeApp) -> tuple[TestClient, str]:
    """The app, and where the file the seeded student just uploaded downloads from."""
    users = InMemoryUserRepository([*stub_users(), another_student()])
    client = resolving_app(fake_app, fake_services(users=users))
    sign_in(client, seeded_user(STUB_STUDENT_ID).identity_provider_ref)
    slot = upload_slot(client, new_draft(client))
    assert client.put(slot["uploadUrl"], content=CONTENT).status_code == 204
    return client, file_url(slot)


def test_another_users_file_is_reported_as_an_unknown_one(fake_app: FakeApp) -> None:
    client, url = _students_upload(fake_app)
    sign_in(client, another_student().identity_provider_ref)

    hidden, unknown = client.get(url), client.get(UNKNOWN)

    assert hidden.status_code == unknown.status_code == 404
    file_id, unknown_id = url.rpartition("/")[2], UNKNOWN.rpartition("/")[2]
    assert hidden.text.replace(file_id, unknown_id) == unknown.text


@pytest.mark.parametrize("viewer", [STUB_STAFF_ID, STUB_ADMIN_ID], ids=["staff", "admin"])
def test_staff_and_admins_download_a_students_file(fake_app: FakeApp, viewer: UserId) -> None:
    client, url = _students_upload(fake_app)
    sign_in(client, seeded_user(viewer).identity_provider_ref)

    response = client.get(url)

    assert response.status_code == 200
    assert response.content == CONTENT
