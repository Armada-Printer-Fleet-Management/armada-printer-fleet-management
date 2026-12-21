from dataclasses import replace

from core_domain.ids import PrintJobId, UserId
from core_domain.print_job import PrintJobStatus
from fastapi.testclient import TestClient

from api.common.authentication import Role
from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import STUB_STAFF_ID, STUB_SUBMITTED_JOB_ID, stub_print_jobs
from api.infrastructure.print_job_memory import InMemoryPrintJobRepository
from api.routers.print_job_file import upload_path
from api.services.request_user import RequestUser, user_resolver
from tests.fake_app import FakeApp, fake_services
from tests.fakes import MemoryFileStore
from tests.print_jobs import CONTENT, file_url, new_draft, upload_slot

UNKNOWN = f"{API_PREFIX}/print-jobs/00000000-0000-4000-8000-0000000000ff/file"
PAST_DRAFT = "This print job is no longer a draft, so its file cannot be changed"


def test_bytes_that_do_not_match_are_refused_and_not_stored(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    slot = upload_slot(file_client, new_draft(file_client))

    response = file_client.put(slot["uploadUrl"], content=CONTENT.lower())

    assert response.status_code == 400
    assert store.objects == {}
    assert file_client.get(file_url(slot)).status_code == 404


def test_disguised_file_is_refused_then_valid_file_uploads_and_submits_on_the_same_draft(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    job_id = new_draft(file_client)
    slot = upload_slot(file_client, job_id)

    refused = file_client.put(slot["uploadUrl"], content=b"\x89PNG\r\n\x1a\n")

    assert refused.status_code == 400
    assert "not G-code" in refused.json()["detail"]
    assert store.objects == {}

    valid = file_client.put(slot["uploadUrl"], content=CONTENT)

    assert valid.status_code == 204
    submitted = file_client.post(
        f"{API_PREFIX}/server.v1.PrintJobService/SubmitPrintJob",
        json={"printJobId": {"value": str(job_id)}},
    )
    assert submitted.status_code == 200


def test_an_unknown_job_is_not_found(file_client: TestClient) -> None:
    assert file_client.put(UNKNOWN, content=CONTENT).status_code == 404


def test_a_malformed_id_is_rejected(file_client: TestClient) -> None:
    response = file_client.put(f"{API_PREFIX}/print-jobs/nope/file")

    assert response.status_code == 422


def test_a_store_outage_is_unavailable_without_its_details(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    slot = upload_slot(file_client, new_draft(file_client))
    store.healthy = False

    response = file_client.put(slot["uploadUrl"], content=CONTENT)

    assert response.status_code == 503
    assert response.json() == {"detail": "file storage is unavailable"}


def test_upload_to_a_job_past_draft_is_refused_and_not_stored(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    response = file_client.put(upload_path(STUB_SUBMITTED_JOB_ID), content=CONTENT)

    assert response.status_code == 409
    assert response.json() == {"detail": PAST_DRAFT}
    assert store.objects == {}


def test_upload_to_a_job_under_review_is_refused_without_naming_its_status(
    fake_app: FakeApp, store: MemoryFileStore
) -> None:
    submitted = next(job for job in stub_print_jobs() if job.id == STUB_SUBMITTED_JOB_ID)
    under_review = replace(submitted, id=PrintJobId.new(), status=PrintJobStatus.UNDER_REVIEW)
    print_jobs = InMemoryPrintJobRepository([*stub_print_jobs(), under_review])
    client = fake_app(fake_services(print_jobs=print_jobs, store=store))

    response = client.put(upload_path(under_review.id), content=CONTENT)

    assert response.status_code == 409
    assert response.json() == {"detail": PAST_DRAFT}
    assert store.objects == {}


def test_a_draft_without_a_file_is_refused(file_client: TestClient) -> None:
    response = file_client.put(upload_path(new_draft(file_client)), content=CONTENT)

    assert response.status_code == 409
    assert "This print job has no file" in response.text


def test_uploading_to_another_users_draft_is_refused_as_an_unknown_job(
    fake_app: FakeApp, store: MemoryFileStore
) -> None:
    fakes = fake_services(store=store)
    print_job_id = new_draft(fake_app(fakes))
    slot = upload_slot(fake_app(fakes), print_job_id)
    another_student = RequestUser(UserId.new(), frozenset({Role.STUDENT}))

    refused = fake_app(fakes, caller=another_student).put(slot["uploadUrl"], content=CONTENT)

    unknown = fake_app().put(upload_path(print_job_id), content=CONTENT)
    assert refused.status_code == unknown.status_code == 404
    assert refused.json() == unknown.json()


def test_staff_upload_to_any_users_draft(fake_app: FakeApp, store: MemoryFileStore) -> None:
    fakes = fake_services(store=store)
    slot = upload_slot(fake_app(fakes), new_draft(fake_app(fakes)))
    staff = RequestUser(STUB_STAFF_ID, frozenset({Role.STAFF}))

    response = fake_app(fakes, caller=staff).put(slot["uploadUrl"], content=CONTENT)

    assert response.status_code == 204


def test_an_upload_without_a_token_is_refused_and_not_stored(
    fake_app: FakeApp, store: MemoryFileStore
) -> None:
    fakes = fake_services(store=store)
    slot = upload_slot(fake_app(fakes), new_draft(fake_app(fakes)))
    signed_out = fake_app(fakes, caller=user_resolver(fakes.services.users))

    response = signed_out.put(slot["uploadUrl"], content=CONTENT)

    assert response.status_code == 401
    assert store.objects == {}
