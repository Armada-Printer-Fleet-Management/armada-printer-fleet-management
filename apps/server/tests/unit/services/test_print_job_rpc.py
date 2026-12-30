from dataclasses import replace
from datetime import timedelta
from uuid import UUID

import pytest
from core_domain.ddd import Unavailable
from core_domain.ids import PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import PrintJob, PrintJobStatus
from core_domain.queue import PrinterQueue
from fastapi.testclient import TestClient

from api.common.authentication import Role
from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import (
    STUB_APPROVED_FILE_ID,
    STUB_APPROVED_JOB_ID,
    STUB_DRAFT_JOB_ID,
    STUB_FINISHED_JOB_ID,
    STUB_IDLE_PRINTER_ID,
    STUB_PRINTER_QUEUE_ID,
    STUB_PRINTING_JOB_ID,
    STUB_PRINTING_PRINTER_ID,
    STUB_STAFF_ID,
    STUB_STUDENT_ID,
    STUB_SUBMITTED_FILE_ID,
    STUB_SUBMITTED_JOB_ID,
    stub_print_jobs,
)
from api.infrastructure.file_memory import InMemoryFileRepository
from api.infrastructure.fleet.simulated_printer_server_plugin import STEP
from api.infrastructure.print_job_memory import InMemoryPrintJobRepository
from api.infrastructure.printer_queue_memory import InMemoryPrinterQueueRepository
from api.routers.print_job_file import upload_path
from api.services.printer_poller import PrinterPoller
from api.services.request_user import RequestUser, user_resolver
from tests.conftest import STUDENT
from tests.fake_app import FakeApp, fake_services, on_app_loop
from tests.fakes import MemoryFileStore
from tests.print_jobs import (
    CONTENT,
    METADATA,
    PRINT_JOB_RPC,
    call,
    file_url,
    new_draft,
    upload_slot,
)
from tests.rpc import Json, id_json, post
from tests.samples import NOW, printer_queue

FILE_PAST_DRAFT = "This print job is no longer a draft, so its file cannot be changed"


def test_get_print_job_returns_the_job_and_its_file(client: TestClient) -> None:
    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)})

    assert body["printJob"]["id"] == id_json(STUB_SUBMITTED_JOB_ID)
    assert body["file"]["id"] == id_json(STUB_SUBMITTED_FILE_ID)


def test_get_print_job_leaves_file_unset_without_an_upload(client: TestClient) -> None:
    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_DRAFT_JOB_ID)})
    assert "file" not in body


def test_get_print_job_omits_a_missing_file_record(fake_app: FakeApp) -> None:
    client = fake_app(fake_services(files=InMemoryFileRepository()))
    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)})

    assert body["printJob"]["fileId"] == id_json(STUB_SUBMITTED_FILE_ID)
    assert "file" not in body


def test_get_print_job_reports_an_unknown_id(client: TestClient) -> None:
    unknown = "00000000-0000-4000-8000-0000000000ff"
    body = call(client, "GetPrintJob", {"printJobId": {"value": unknown}}, expect=404)
    assert body["code"] == "not_found"


def test_get_print_job_rejects_a_malformed_id(client: TestClient) -> None:
    body = call(client, "GetPrintJob", {"printJobId": {"value": "nope"}}, expect=400)
    assert body == {"code": "invalid_argument", "message": "print_job_id must be a UUID"}


def test_assign_refused_by_a_busy_printer(fake_app: FakeApp) -> None:
    client = fake_app(caller=STAFF)
    busy = id_json(STUB_IDLE_PRINTER_ID)
    call(
        client,
        "TransitionPrintJob",
        {"printJobId": id_json(STUB_APPROVED_JOB_ID), "assign": {"printerId": busy}},
    )
    call(
        client,
        "TransitionPrintJob",
        {"printJobId": id_json(STUB_SUBMITTED_JOB_ID), "startReview": {}},
    )
    call(
        client, "TransitionPrintJob", {"printJobId": id_json(STUB_SUBMITTED_JOB_ID), "approve": {}}
    )

    second = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID), "assign": {"printerId": busy}}
    assert call(client, "TransitionPrintJob", second, expect=400)["code"] == "failed_precondition"
    unchanged = call(client, "GetPrintJob", {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)})
    assert unchanged["printJob"]["status"] == "PRINT_JOB_STATUS_APPROVED"


def test_move_to_queue_refuses_an_unknown_queue(client: TestClient) -> None:
    unknown = {"value": "00000000-0000-4000-8000-0000000004ff"}
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "moveToQueue": {"printerQueueId": unknown}}
    assert call(client, "TransitionPrintJob", job, expect=404)["code"] == "not_found"


def test_upload_url_is_https_behind_a_proxy_that_terminates_it(client: TestClient) -> None:
    response = client.post(
        f"{PRINT_JOB_RPC}/CreatePrintJobUpload",
        json={"printJobId": id_json(STUB_DRAFT_JOB_ID), "metadata": METADATA},
        headers={"Host": "fleet.example.test", "X-Forwarded-Proto": "https"},
    )

    assert response.json()["slot"]["uploadUrl"].startswith(
        f"https://fleet.example.test{API_PREFIX}/print-jobs/"
    )


def test_a_second_upload_replaces_the_file(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_DRAFT_JOB_ID), "metadata": METADATA}
    first = call(client, "CreatePrintJobUpload", job)["slot"]["fileId"]
    second = call(client, "CreatePrintJobUpload", job)["slot"]["fileId"]

    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_DRAFT_JOB_ID)})
    assert first != second
    assert body["printJob"]["fileId"] == second


def test_upload_refused_for_a_job_past_draft(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID), "metadata": METADATA}
    body = call(client, "CreatePrintJobUpload", job, expect=400)
    assert body["code"] == "failed_precondition"


@pytest.mark.parametrize(
    "metadata",
    [
        {**METADATA, "fileType": "FILE_TYPE_UNSPECIFIED"},
        {**METADATA, "sizeBytes": "0"},
        {**METADATA, "sha256": "not a hash"},
        {**METADATA, "filename": ""},
    ],
)
def test_upload_rejects_bad_metadata(client: TestClient, metadata: Json) -> None:
    job = {"printJobId": id_json(STUB_DRAFT_JOB_ID), "metadata": metadata}
    body = call(client, "CreatePrintJobUpload", job, expect=400)
    assert body["code"] == "invalid_argument"

    unchanged = call(client, "GetPrintJob", {"printJobId": id_json(STUB_DRAFT_JOB_ID)})
    assert "fileId" not in unchanged["printJob"]


def test_submit_refused_without_an_upload(client: TestClient) -> None:
    body = call(client, "SubmitPrintJob", {"printJobId": id_json(STUB_DRAFT_JOB_ID)}, expect=400)
    assert body["code"] == "failed_precondition"


def test_start_review_refused_by_the_rule(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "startReview": {}}
    assert call(client, "TransitionPrintJob", job, expect=400)["code"] == "failed_precondition"


def test_reject_records_the_reason(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)}
    call(client, "TransitionPrintJob", {**job, "startReview": {}})

    body = call(client, "TransitionPrintJob", {**job, "reject": {"reason": "Too large"}})

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_REJECTED"
    assert body["printJob"]["statusReason"] == "Too large"


def test_reject_refused_without_a_reason(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)}
    call(client, "TransitionPrintJob", {**job, "startReview": {}})

    body = call(client, "TransitionPrintJob", {**job, "reject": {}}, expect=400)
    assert body["code"] == "failed_precondition"


def test_assign_rejects_a_malformed_printer_id(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "assign": {"printerId": {"value": "x"}}}
    body = call(client, "TransitionPrintJob", job, expect=400)
    assert body == {"code": "invalid_argument", "message": "printer_id must be a UUID"}


def test_transition_requires_an_action(client: TestClient) -> None:
    body = call(client, "TransitionPrintJob", {"printJobId": id_json(STUB_APPROVED_JOB_ID)}, 400)
    assert body["code"] == "invalid_argument"


def test_list_pages_through_every_job_with_its_files(client: TestClient) -> None:
    first = call(client, "ListPrintJobs", {"page": {"pageSize": 3}})
    token = first["page"]["nextPageToken"]
    second = call(client, "ListPrintJobs", {"page": {"pageSize": 3, "pageToken": token}})

    ids = [job["id"] for page in (first, second) for job in page["printJobs"]]
    assert ids == [
        id_json(STUB_DRAFT_JOB_ID),
        id_json(STUB_SUBMITTED_JOB_ID),
        id_json(STUB_APPROVED_JOB_ID),
        id_json(STUB_PRINTING_JOB_ID),
        id_json(STUB_FINISHED_JOB_ID),
    ]
    assert {file["id"]["value"] for file in first["files"]} == {
        str(STUB_SUBMITTED_FILE_ID),
        str(STUB_APPROVED_FILE_ID),
    }
    assert "nextPageToken" not in second.get("page", {})


def test_list_rejects_a_bad_page_token(client: TestClient) -> None:
    body = call(client, "ListPrintJobs", {"page": {"pageToken": "nope"}}, expect=400)
    assert body["code"] == "invalid_argument"


def test_staff_fail_a_printing_job_with_a_reason(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_PRINTING_JOB_ID)}
    body = call(client, "TransitionPrintJob", {**job, "fail": {"reason": "Spaghetti at layer 40"}})

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_FAILED"
    assert body["printJob"]["statusReason"] == "Spaghetti at layer 40"


_UNKNOWN_JOB = {"value": "00000000-0000-4000-8000-0000000000ff"}
_UNKNOWN_PRINTER = {"value": "00000000-0000-4000-8000-0000000003ff"}
_SECOND_QUEUE_ID = PrinterQueueId(UUID("00000000-0000-4000-8000-000000000402"))


def _client_with_queues(fake_app: FakeApp, *queues: PrinterQueue) -> TestClient:
    return fake_app(fake_services(printer_queues=InMemoryPrinterQueueRepository(queues)))


def test_create_print_job_makes_a_draft_for_the_caller(client: TestClient) -> None:
    created = call(client, "CreatePrintJob", {"userNotes": "Please use PLA"})["printJob"]

    assert created["status"] == "PRINT_JOB_STATUS_DRAFT"
    assert created["userId"] == id_json(STUB_STUDENT_ID)
    assert created["userNotes"] == "Please use PLA"


def test_submit_puts_an_uploaded_job_in_the_open_queue(fake_app: FakeApp) -> None:
    fakes = fake_services()
    client = fake_app(fakes)
    job = {"printJobId": id_json(STUB_DRAFT_JOB_ID)}
    slot = upload_slot(client, STUB_DRAFT_JOB_ID)
    assert client.put(slot["uploadUrl"], content=CONTENT).status_code == 204

    body = call(client, "SubmitPrintJob", job)

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_SUBMITTED"
    assert body["file"]["id"] == slot["fileId"]
    staff_view = call(fake_app(fakes, caller=STAFF), "GetPrintJob", job)["printJob"]
    assert staff_view["status"] == "PRINT_JOB_STATUS_SUBMITTED"
    assert staff_view["printerQueueId"] == id_json(STUB_PRINTER_QUEUE_ID)


def test_submit_refused_while_no_queue_accepts_jobs(fake_app: FakeApp) -> None:
    client = _client_with_queues(
        fake_app, printer_queue(is_active=False, printer_queue_id=STUB_PRINTER_QUEUE_ID)
    )
    slot = upload_slot(client, STUB_DRAFT_JOB_ID)
    client.put(slot["uploadUrl"], content=CONTENT)
    job = {"printJobId": id_json(STUB_DRAFT_JOB_ID)}

    body = call(client, "SubmitPrintJob", job, expect=400)

    assert body == {
        "code": "failed_precondition",
        "message": "No printer queue is accepting print jobs",
    }
    assert call(client, "GetPrintJob", job)["printJob"]["status"] == "PRINT_JOB_STATUS_DRAFT"


@pytest.mark.parametrize(
    ("rpc", "body"),
    [
        ("CreatePrintJobUpload", {"printJobId": _UNKNOWN_JOB, "metadata": METADATA}),
        ("DeletePrintJobFile", {"printJobId": _UNKNOWN_JOB}),
        ("SubmitPrintJob", {"printJobId": _UNKNOWN_JOB}),
        ("TransitionPrintJob", {"printJobId": _UNKNOWN_JOB, "approve": {}}),
    ],
    ids=["upload", "delete_file", "submit", "transition"],
)
def test_an_unknown_job_is_not_found(client: TestClient, rpc: str, body: Json) -> None:
    assert call(client, rpc, body, expect=404)["code"] == "not_found"


def test_approve_a_job_under_review(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)}
    call(client, "TransitionPrintJob", {**job, "startReview": {}})

    body = call(client, "TransitionPrintJob", {**job, "approve": {}})

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_APPROVED"


def test_assign_an_approved_job_to_an_idle_printer(client: TestClient) -> None:
    printer = id_json(STUB_IDLE_PRINTER_ID)
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "assign": {"printerId": printer}}

    body = call(client, "TransitionPrintJob", job)

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_ASSIGNED"
    assert body["printJob"]["printerId"] == printer


def test_complete_refused_for_a_job_still_printing(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_PRINTING_JOB_ID), "complete": {}}
    assert call(client, "TransitionPrintJob", job, expect=400)["code"] == "failed_precondition"


def test_complete_a_finished_job(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_FINISHED_JOB_ID), "complete": {}}

    body = call(client, "TransitionPrintJob", job)

    assert body["printJob"]["status"] == "PRINT_JOB_STATUS_COMPLETED"


def test_move_to_queue_changes_the_jobs_queue(fake_app: FakeApp) -> None:
    client = _client_with_queues(
        fake_app,
        printer_queue(is_active=True, printer_queue_id=STUB_PRINTER_QUEUE_ID),
        printer_queue(is_active=True, printer_queue_id=_SECOND_QUEUE_ID),
    )
    second = id_json(_SECOND_QUEUE_ID)
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "moveToQueue": {"printerQueueId": second}}

    body = call(client, "TransitionPrintJob", job)

    assert body["printJob"]["printerQueueId"] == second


def test_upload_requires_a_host_header(client: TestClient) -> None:
    response = client.post(
        f"{PRINT_JOB_RPC}/CreatePrintJobUpload",
        json={"printJobId": id_json(STUB_DRAFT_JOB_ID), "metadata": METADATA},
        headers={"Host": ""},
    )

    assert response.status_code == 400
    assert response.json() == {"code": "invalid_argument", "message": "the Host header is required"}


def test_assign_to_an_unknown_printer_is_not_found(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_APPROVED_JOB_ID), "assign": {"printerId": _UNKNOWN_PRINTER}}
    assert call(client, "TransitionPrintJob", job, expect=404)["code"] == "not_found"


def test_fail_refused_without_a_reason(client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_PRINTING_JOB_ID), "fail": {}}
    assert call(client, "TransitionPrintJob", job, expect=400)["code"] == "failed_precondition"


class _UnavailablePrintJobs(InMemoryPrintJobRepository):
    async def get(self, entity_id: PrintJobId) -> PrintJob:
        raise Unavailable("database") from OSError("db.internal refused the connection")


def test_a_database_outage_is_unavailable_without_its_cause(fake_app: FakeApp) -> None:
    client = fake_app(fake_services(print_jobs=_UnavailablePrintJobs()))

    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_DRAFT_JOB_ID)}, expect=503)

    assert body == {"code": "unavailable", "message": "database is unavailable"}


def test_a_job_goes_from_creation_to_completed(fake_app: FakeApp) -> None:
    now = [NOW]
    fakes = fake_services(clock=lambda: now[0])
    client = fake_app(fakes)
    poller = PrinterPoller(fakes.services.printers, fakes.services.print_jobs, timedelta(seconds=1))
    created = call(client, "CreatePrintJob", {"userNotes": "Please use PLA"})["printJob"]
    assert created["status"] == "PRINT_JOB_STATUS_DRAFT"
    assert created["userId"] == id_json(STUB_STUDENT_ID)
    job = {"printJobId": created["id"]}

    slot = call(client, "CreatePrintJobUpload", {**job, "metadata": METADATA})["slot"]
    file_path = upload_path(PrintJobId(UUID(created["id"]["value"])))
    assert slot["uploadUrl"] == f"http://testserver{file_path}"
    assert client.put(slot["uploadUrl"], content=CONTENT).status_code == 204

    submitted = call(client, "SubmitPrintJob", job)
    assert submitted["printJob"]["status"] == "PRINT_JOB_STATUS_SUBMITTED"
    assert submitted["file"]["id"] == slot["fileId"]

    call(client, "TransitionPrintJob", {**job, "startReview": {}})
    call(client, "TransitionPrintJob", {**job, "approve": {}})
    printer = id_json(STUB_IDLE_PRINTER_ID)
    assigned = call(client, "TransitionPrintJob", {**job, "assign": {"printerId": printer}})
    assert assigned["printJob"]["status"] == "PRINT_JOB_STATUS_ASSIGNED"
    assert assigned["printJob"]["printerId"] == printer

    on_app_loop(client, poller.poll)
    assert call(client, "GetPrintJob", job)["printJob"]["status"] == "PRINT_JOB_STATUS_IN_PROGRESS"
    refused = call(client, "TransitionPrintJob", {**job, "complete": {}}, expect=400)
    assert refused["code"] == "failed_precondition"

    now[0] += STEP * 4
    on_app_loop(client, poller.poll)
    assert call(client, "GetPrintJob", job)["printJob"]["status"] == "PRINT_JOB_STATUS_IN_PROGRESS"
    completed = call(client, "TransitionPrintJob", {**job, "complete": {}})
    assert completed["printJob"]["status"] == "PRINT_JOB_STATUS_COMPLETED"


def uploaded_draft(client: TestClient) -> tuple[PrintJobId, Json]:
    """A new draft whose file's bytes are uploaded, and its upload slot."""
    draft = new_draft(client)
    slot = upload_slot(client, draft)
    client.put(slot["uploadUrl"], content=CONTENT)
    return draft, slot


def test_delete_print_job_file_rejects_a_malformed_id(client: TestClient) -> None:
    body = call(client, "DeletePrintJobFile", {"printJobId": {"value": "nope"}}, expect=400)

    assert body == {"code": "invalid_argument", "message": "print_job_id must be a UUID"}


def test_a_deleted_file_is_gone(file_client: TestClient) -> None:
    draft, slot = uploaded_draft(file_client)

    call(file_client, "DeletePrintJobFile", {"printJobId": id_json(draft)})

    assert file_client.get(file_url(slot)).status_code == 404


def test_delete_print_job_file_leaves_the_draft_without_a_file(file_client: TestClient) -> None:
    draft, _ = uploaded_draft(file_client)

    deleted = call(file_client, "DeletePrintJobFile", {"printJobId": id_json(draft)})

    assert deleted["printJob"]["status"] == "PRINT_JOB_STATUS_DRAFT"
    assert "fileId" not in deleted["printJob"]
    job = call(file_client, "GetPrintJob", {"printJobId": id_json(draft)})["printJob"]
    assert "fileId" not in job


def test_a_store_outage_on_delete_is_unavailable(
    file_client: TestClient, store: MemoryFileStore
) -> None:
    draft, _ = uploaded_draft(file_client)
    store.healthy = False

    body = call(file_client, "DeletePrintJobFile", {"printJobId": id_json(draft)}, expect=503)

    assert body == {"code": "unavailable", "message": "file storage is unavailable"}


def test_delete_print_job_file_refused_past_draft_keeps_the_file(file_client: TestClient) -> None:
    job = {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)}

    body = call(file_client, "DeletePrintJobFile", job, expect=400)

    assert body["code"] == "failed_precondition"
    assert body["message"] == FILE_PAST_DRAFT
    assert call(file_client, "GetPrintJob", job)["printJob"]["fileId"] == id_json(
        STUB_SUBMITTED_FILE_ID
    )
    file_body = {"fileId": id_json(STUB_SUBMITTED_FILE_ID)}
    post(file_client, f"{API_PREFIX}/server.v1.FileService/GetFile", file_body)


def test_delete_print_job_file_refused_for_a_draft_without_a_file(client: TestClient) -> None:
    job = {"printJobId": id_json(new_draft(client))}

    body = call(client, "DeletePrintJobFile", job, expect=400)

    assert body == {"code": "failed_precondition", "message": "This print job has no file"}


# Scoping to the signed-in user

ANOTHER_STUDENT = RequestUser(UserId.new(), frozenset({Role.STUDENT}))
STAFF = RequestUser(STUB_STAFF_ID, frozenset({Role.STAFF}))


def _seeded_job(print_job_id: PrintJobId) -> PrintJob:
    return next(job for job in stub_print_jobs() if job.id == print_job_id)


def _another_students_job() -> PrintJob:
    return replace(
        _seeded_job(STUB_SUBMITTED_JOB_ID), id=PrintJobId.new(), user_id=ANOTHER_STUDENT.user_id
    )


def _with_jobs(*print_jobs: PrintJob) -> InMemoryPrintJobRepository:
    return InMemoryPrintJobRepository([*stub_print_jobs(), *print_jobs])


def test_a_student_lists_only_their_own_jobs(fake_app: FakeApp) -> None:
    client = fake_app(fake_services(print_jobs=_with_jobs(_another_students_job())))

    listed = call(client, "ListPrintJobs", {})["printJobs"]

    assert sorted(job["id"]["value"] for job in listed) == sorted(
        str(job.id) for job in stub_print_jobs()
    )


def test_a_student_gets_their_own_job(fake_app: FakeApp) -> None:
    print_job = _another_students_job()
    client = fake_app(fake_services(print_jobs=_with_jobs(print_job)), caller=ANOTHER_STUDENT)

    body = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})

    assert body["printJob"]["id"] == id_json(print_job.id)


def test_another_users_job_is_reported_as_an_unknown_job(fake_app: FakeApp) -> None:
    print_job = _another_students_job()
    job = {"printJobId": id_json(print_job.id)}
    with_it = fake_app(fake_services(print_jobs=_with_jobs(print_job)))
    without_it = fake_app()

    refused = call(with_it, "GetPrintJob", job, expect=404)

    assert refused == call(without_it, "GetPrintJob", job, expect=404)


def test_staff_get_any_users_job(fake_app: FakeApp) -> None:
    print_job = _another_students_job()
    client = fake_app(fake_services(print_jobs=_with_jobs(print_job)), caller=STAFF)

    body = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})

    assert body["printJob"]["userId"] == id_json(ANOTHER_STUDENT.user_id)


def _another_students_draft(fake_app: FakeApp, caller: RequestUser) -> tuple[TestClient, Json]:
    """The app as caller, and another student's draft holding an uploaded file."""
    fakes = fake_services(print_jobs=InMemoryPrintJobRepository(stub_print_jobs()))
    owner = fake_app(fakes, caller=ANOTHER_STUDENT)
    print_job_id = new_draft(owner)
    slot = upload_slot(owner, print_job_id)
    assert owner.put(slot["uploadUrl"], content=CONTENT).status_code == 204
    return fake_app(fakes, caller=caller), {"printJobId": id_json(print_job_id)}


CHANGES_BY_OWNER = pytest.mark.parametrize(
    ("rpc", "extra"),
    [
        ("CreatePrintJobUpload", {"metadata": METADATA}),
        ("DeletePrintJobFile", {}),
        ("SubmitPrintJob", {}),
    ],
    ids=["create upload", "delete file", "submit"],
)


@CHANGES_BY_OWNER
def test_changing_another_users_draft_is_refused_as_an_unknown_job(
    fake_app: FakeApp, rpc: str, extra: Json
) -> None:
    client, job = _another_students_draft(fake_app, STUDENT)

    refused = call(client, rpc, {**job, **extra}, expect=404)

    assert refused == call(fake_app(), rpc, {**job, **extra}, expect=404)


@CHANGES_BY_OWNER
def test_staff_change_any_users_draft(fake_app: FakeApp, rpc: str, extra: Json) -> None:
    client, job = _another_students_draft(fake_app, STAFF)

    call(client, rpc, {**job, **extra})


def test_get_print_job_without_a_token_is_unauthenticated(fake_app: FakeApp) -> None:
    fakes = fake_services()
    client = fake_app(fakes, caller=user_resolver(fakes.services.users))

    body = call(client, "GetPrintJob", {"printJobId": id_json(STUB_SUBMITTED_JOB_ID)}, expect=401)

    assert body["code"] == "unauthenticated"


def test_a_new_job_belongs_to_the_signed_in_user(fake_app: FakeApp) -> None:
    client = fake_app(caller=ANOTHER_STUDENT)

    created = call(client, "CreatePrintJob", {"userNotes": ""})["printJob"]

    assert created["userId"] == id_json(ANOTHER_STUDENT.user_id)


def test_an_uploaded_file_belongs_to_the_signed_in_user(fake_app: FakeApp) -> None:
    client = fake_app(caller=ANOTHER_STUDENT)
    print_job_id = new_draft(client)
    upload_slot(client, print_job_id)

    body = call(client, "GetPrintJob", {"printJobId": id_json(print_job_id)})

    assert body["file"]["userId"] == id_json(ANOTHER_STUDENT.user_id)


def test_a_job_staff_create_belongs_to_them(fake_app: FakeApp) -> None:
    client = fake_app(caller=STAFF)

    created = call(client, "CreatePrintJob", {"userNotes": ""})["printJob"]

    assert created["userId"] == id_json(STUB_STAFF_ID)


IN_BETWEEN = [
    PrintJobStatus.UNDER_REVIEW,
    PrintJobStatus.APPROVED,
    PrintJobStatus.ASSIGNED,
    PrintJobStatus.PRINTING,
    PrintJobStatus.FINISHED,
]


@pytest.mark.parametrize("status", IN_BETWEEN, ids=lambda status: status.name)
def test_a_student_sees_an_in_between_status_as_in_progress(
    fake_app: FakeApp, status: PrintJobStatus
) -> None:
    print_job = replace(_seeded_job(STUB_SUBMITTED_JOB_ID), id=PrintJobId.new(), status=status)
    client = fake_app(fake_services(print_jobs=InMemoryPrintJobRepository([print_job])))

    got = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})["printJob"]
    listed = call(client, "ListPrintJobs", {})["printJobs"]

    assert got["status"] == "PRINT_JOB_STATUS_IN_PROGRESS"
    assert [job["status"] for job in listed] == ["PRINT_JOB_STATUS_IN_PROGRESS"]


@pytest.mark.parametrize(
    ("status", "shown"),
    [
        (PrintJobStatus.SUBMITTED, "PRINT_JOB_STATUS_SUBMITTED"),
        (PrintJobStatus.COMPLETED, "PRINT_JOB_STATUS_COMPLETED"),
    ],
)
def test_a_student_sees_distinct_start_and_end_statuses(
    fake_app: FakeApp, status: PrintJobStatus, shown: str
) -> None:
    print_job = replace(_seeded_job(STUB_SUBMITTED_JOB_ID), id=PrintJobId.new(), status=status)
    client = fake_app(fake_services(print_jobs=InMemoryPrintJobRepository([print_job])))

    got = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})["printJob"]
    listed = call(client, "ListPrintJobs", {})["printJobs"]

    assert got["status"] == shown
    assert [job["status"] for job in listed] == [shown]


def _assigned_job() -> PrintJob:
    return replace(
        _seeded_job(STUB_PRINTING_JOB_ID), id=PrintJobId.new(), status=PrintJobStatus.ASSIGNED
    )


def test_a_student_is_not_shown_the_printer_or_queue_of_their_job(fake_app: FakeApp) -> None:
    print_job = _assigned_job()
    client = fake_app(fake_services(print_jobs=_with_jobs(print_job)))

    body = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})

    assert "printerId" not in body["printJob"]
    assert "printerQueueId" not in body["printJob"]


def test_staff_are_shown_the_printer_and_queue_of_a_job(fake_app: FakeApp) -> None:
    print_job = _assigned_job()
    client = fake_app(fake_services(print_jobs=_with_jobs(print_job)), caller=STAFF)

    body = call(client, "GetPrintJob", {"printJobId": id_json(print_job.id)})

    assert body["printJob"]["printerId"] == id_json(STUB_PRINTING_PRINTER_ID)
    assert body["printJob"]["printerQueueId"] == id_json(STUB_PRINTER_QUEUE_ID)


SUBMIT_PAST_DRAFT = "This print job is no longer a draft, so it cannot be submitted"


@pytest.mark.parametrize(
    ("rpc", "extra", "message"),
    [
        ("CreatePrintJobUpload", {"metadata": METADATA}, FILE_PAST_DRAFT),
        ("DeletePrintJobFile", {}, FILE_PAST_DRAFT),
        ("SubmitPrintJob", {}, SUBMIT_PAST_DRAFT),
    ],
    ids=["create upload", "delete file", "submit"],
)
def test_changing_a_job_under_review_is_refused_without_naming_its_status(
    fake_app: FakeApp, rpc: str, extra: Json, message: str
) -> None:
    print_job = replace(
        _seeded_job(STUB_SUBMITTED_JOB_ID), id=PrintJobId.new(), status=PrintJobStatus.UNDER_REVIEW
    )
    client = fake_app(fake_services(print_jobs=_with_jobs(print_job)))

    body = call(client, rpc, {"printJobId": id_json(print_job.id), **extra}, expect=400)

    assert body == {"code": "failed_precondition", "message": message}


ACTIVE = [
    "PRINT_JOB_STATUS_DRAFT",
    "PRINT_JOB_STATUS_SUBMITTED",
    "PRINT_JOB_STATUS_IN_PROGRESS",
]
HISTORY = [
    "PRINT_JOB_STATUS_COMPLETED",
    "PRINT_JOB_STATUS_REJECTED",
    "PRINT_JOB_STATUS_NOT_PRINTED",
]


def _one_job_in_every_status(user_id: UserId) -> list[PrintJob]:
    seeded = _seeded_job(STUB_SUBMITTED_JOB_ID)
    return [
        replace(seeded, id=PrintJobId.new(), user_id=user_id, status=status)
        for status in PrintJobStatus
    ]


def _listed_ids(client: TestClient, body: Json) -> set[str]:
    # JSON leaves out an empty list.
    listed = call(client, "ListPrintJobs", body).get("printJobs", [])
    return {job["id"]["value"] for job in listed}


def test_the_active_and_history_filters_split_a_students_jobs(fake_app: FakeApp) -> None:
    print_jobs = _one_job_in_every_status(STUB_STUDENT_ID)
    client = fake_app(fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)))

    active = _listed_ids(client, {"statuses": ACTIVE, "ownOnly": True})
    history = _listed_ids(client, {"statuses": HISTORY, "ownOnly": True})

    shown = {str(job.id): job.visible_status(sees_every_status=False).name for job in print_jobs}
    assert active == {
        job_id for job_id, name in shown.items() if f"PRINT_JOB_STATUS_{name}" in ACTIVE
    }
    assert history == {
        job_id for job_id, name in shown.items() if f"PRINT_JOB_STATUS_{name}" in HISTORY
    }
    assert active.isdisjoint(history)
    assert active | history == set(shown)


def test_a_student_filtering_by_a_staff_only_status_gets_no_jobs(fake_app: FakeApp) -> None:
    print_jobs = _one_job_in_every_status(STUB_STUDENT_ID)
    client = fake_app(fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)))

    assert _listed_ids(client, {"statuses": ["PRINT_JOB_STATUS_UNDER_REVIEW"]}) == set()


def test_staff_filtering_by_a_student_status_without_own_only_get_no_jobs(
    fake_app: FakeApp,
) -> None:
    print_jobs = _one_job_in_every_status(STUB_STUDENT_ID)
    client = fake_app(
        fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)), caller=STAFF
    )

    assert _listed_ids(client, {"statuses": ["PRINT_JOB_STATUS_IN_PROGRESS"]}) == set()


@pytest.mark.parametrize(
    "status", ["PRINT_JOB_STATUS_UNSPECIFIED", 99], ids=["unspecified", "unknown"]
)
def test_filtering_by_an_invalid_status_is_an_invalid_argument(
    client: TestClient, status: str | int
) -> None:
    body = call(client, "ListPrintJobs", {"statuses": [status]}, expect=400)

    assert body["code"] == "invalid_argument"


def test_no_statuses_lists_every_job_staff_may_see(fake_app: FakeApp) -> None:
    print_jobs = _one_job_in_every_status(ANOTHER_STUDENT.user_id)
    client = fake_app(
        fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)), caller=STAFF
    )

    assert _listed_ids(client, {"statuses": []}) == {str(job.id) for job in print_jobs}


def _staff_and_student_jobs() -> list[PrintJob]:
    return [
        *_one_job_in_every_status(STUB_STAFF_ID),
        *_one_job_in_every_status(STUB_STUDENT_ID),
    ]


def test_staff_asking_for_their_own_jobs_get_only_those(fake_app: FakeApp) -> None:
    print_jobs = _staff_and_student_jobs()
    client = fake_app(
        fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)), caller=STAFF
    )

    own = _listed_ids(client, {"ownOnly": True, "page": {"pageSize": 100}})

    assert own == {str(job.id) for job in print_jobs if job.user_id == STUB_STAFF_ID}


def test_staff_not_asking_for_their_own_jobs_get_every_job_as_it_is(fake_app: FakeApp) -> None:
    print_jobs = _staff_and_student_jobs()
    client = fake_app(
        fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)), caller=STAFF
    )

    listed = call(client, "ListPrintJobs", {"page": {"pageSize": 100}})["printJobs"]

    assert {job["id"]["value"]: job["status"] for job in listed} == {
        str(job.id): f"PRINT_JOB_STATUS_{job.status.name}" for job in print_jobs
    }


def test_a_student_gets_the_same_list_with_or_without_own_only(fake_app: FakeApp) -> None:
    print_jobs = _staff_and_student_jobs()
    client = fake_app(fake_services(print_jobs=InMemoryPrintJobRepository(print_jobs)))
    page = {"pageSize": 100}

    with_flag = call(client, "ListPrintJobs", {"ownOnly": True, "page": page})["printJobs"]
    without_flag = call(client, "ListPrintJobs", {"page": page})["printJobs"]

    assert with_flag == without_flag
    assert {job["id"]["value"] for job in with_flag} == {
        str(job.id) for job in print_jobs if job.user_id == STUB_STUDENT_ID
    }


def _jobs_in_two_queues(user_id: UserId) -> tuple[PrintJob, PrintJob]:
    """The user's submitted jobs: the first in the seeded queue, the second in another."""
    seeded = replace(_seeded_job(STUB_SUBMITTED_JOB_ID), user_id=user_id)
    return (
        replace(seeded, id=PrintJobId.new(), printer_queue_id=STUB_PRINTER_QUEUE_ID),
        replace(seeded, id=PrintJobId.new(), printer_queue_id=PrinterQueueId.new()),
    )


def test_staff_filtering_by_a_queue_get_only_its_jobs(fake_app: FakeApp) -> None:
    in_queue, elsewhere = _jobs_in_two_queues(STUB_STUDENT_ID)
    jobs = InMemoryPrintJobRepository([in_queue, elsewhere])
    client = fake_app(fake_services(print_jobs=jobs), caller=STAFF)

    listed = _listed_ids(client, {"printerQueueId": id_json(STUB_PRINTER_QUEUE_ID)})

    assert listed == {str(in_queue.id)}


def test_a_student_filtering_by_a_queue_gets_only_their_own_jobs_in_it(fake_app: FakeApp) -> None:
    own_in_queue, own_elsewhere = _jobs_in_two_queues(STUB_STUDENT_ID)
    others_in_queue, others_elsewhere = _jobs_in_two_queues(ANOTHER_STUDENT.user_id)
    jobs = InMemoryPrintJobRepository(
        [own_in_queue, own_elsewhere, others_in_queue, others_elsewhere]
    )
    client = fake_app(fake_services(print_jobs=jobs))

    listed = _listed_ids(client, {"printerQueueId": id_json(STUB_PRINTER_QUEUE_ID)})

    assert listed == {str(own_in_queue.id)}


def test_filtering_by_a_malformed_queue_id_is_an_invalid_argument(client: TestClient) -> None:
    body = call(client, "ListPrintJobs", {"printerQueueId": {"value": "nope"}}, expect=400)

    assert body == {"code": "invalid_argument", "message": "printer_queue_id must be a UUID"}
