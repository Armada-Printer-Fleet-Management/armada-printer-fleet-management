from collections.abc import Iterable

import pytest
from core_domain.content_asset import File, FileType
from core_domain.ddd import Unavailable
from core_domain.ids import FileId, UserId
from fastapi.testclient import TestClient

from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import (
    STUB_ADMIN_ID,
    STUB_APPROVED_FILE_ID,
    STUB_STAFF_ID,
    STUB_STUDENT_ID,
    STUB_SUBMITTED_FILE_ID,
    stub_files,
)
from api.infrastructure.file_memory import InMemoryFileRepository
from tests.fake_app import FakeApp, fake_services
from tests.rpc import Json, id_json, post
from tests.samples import NOW
from tests.sign_in import resolving_app, seeded_user, sign_in

_RPC = f"{API_PREFIX}/server.v1.FileService"
_UNKNOWN = {"value": "00000000-0000-4000-8000-0000000002ff"}


def test_get_file_returns_the_file(client: TestClient) -> None:
    file = post(client, f"{_RPC}/GetFile", {"fileId": id_json(STUB_SUBMITTED_FILE_ID)})["file"]

    assert file["id"] == id_json(STUB_SUBMITTED_FILE_ID)
    assert file["userId"] == id_json(STUB_STUDENT_ID)
    assert file["filename"] == "stub-submitted.gcode"
    assert file["sizeBytes"] == "1024"
    assert file["fileType"] == "FILE_TYPE_GCODE"


def test_get_file_reports_an_unknown_id(client: TestClient) -> None:
    assert post(client, f"{_RPC}/GetFile", {"fileId": _UNKNOWN}, expect=404)["code"] == "not_found"


def test_list_files_skips_unknown_ids(client: TestClient) -> None:
    ids = [id_json(STUB_SUBMITTED_FILE_ID), _UNKNOWN, id_json(STUB_APPROVED_FILE_ID)]

    files = post(client, f"{_RPC}/ListFiles", {"fileIds": ids})["files"]

    assert sorted(file["id"]["value"] for file in files) == sorted(
        [str(STUB_SUBMITTED_FILE_ID), str(STUB_APPROVED_FILE_ID)]
    )


@pytest.mark.parametrize(
    ("rpc", "body"),
    [("GetFile", {"fileId": {"value": "nope"}}), ("ListFiles", {"fileIds": [{"value": "nope"}]})],
    ids=["get", "list"],
)
def test_a_malformed_id_is_rejected(client: TestClient, rpc: str, body: Json) -> None:
    assert post(client, f"{_RPC}/{rpc}", body, expect=400) == {
        "code": "invalid_argument",
        "message": "file_id must be a UUID",
    }


def _with_another_users_file(fake_app: FakeApp) -> tuple[TestClient, File]:
    """The app signed in as the seeded student, and a file someone else uploaded."""
    file = File.create(UserId.new(), "theirs.gcode", FileType.GCODE, 1024, "0" * 64, NOW)
    return fake_app(fake_services(files=InMemoryFileRepository([*stub_files(), file]))), file


def test_get_file_reports_another_users_file_as_an_unknown_one(fake_app: FakeApp) -> None:
    client, theirs = _with_another_users_file(fake_app)

    hidden = post(client, f"{_RPC}/GetFile", {"fileId": id_json(theirs.id)}, 404)
    unknown = post(client, f"{_RPC}/GetFile", {"fileId": _UNKNOWN}, 404)

    assert hidden["code"] == unknown["code"] == "not_found"
    assert hidden["message"].replace(str(theirs.id), _UNKNOWN["value"]) == unknown["message"]


def test_list_files_leaves_out_another_users_files(fake_app: FakeApp) -> None:
    client, theirs = _with_another_users_file(fake_app)
    ids = [id_json(theirs.id), id_json(STUB_SUBMITTED_FILE_ID)]

    files = post(client, f"{_RPC}/ListFiles", {"fileIds": ids})["files"]

    assert [file["id"] for file in files] == [id_json(STUB_SUBMITTED_FILE_ID)]


@pytest.mark.parametrize("viewer", [STUB_STAFF_ID, STUB_ADMIN_ID], ids=["staff", "admin"])
def test_staff_and_admins_get_and_list_a_students_file(fake_app: FakeApp, viewer: UserId) -> None:
    app = resolving_app(fake_app, fake_services())
    client = sign_in(app, seeded_user(viewer).identity_provider_ref)
    file_id = id_json(STUB_SUBMITTED_FILE_ID)

    file = post(client, f"{_RPC}/GetFile", {"fileId": file_id})["file"]
    files = post(client, f"{_RPC}/ListFiles", {"fileIds": [file_id]})["files"]

    assert file["id"] == file_id
    assert files == [file]


class _UnavailableFiles(InMemoryFileRepository):
    async def get(self, entity_id: FileId) -> File:
        raise Unavailable("database") from OSError("db.internal refused the connection")

    async def get_many(self, file_ids: Iterable[FileId]) -> list[File]:
        raise Unavailable("database") from OSError("db.internal refused the connection")


@pytest.mark.parametrize(
    ("rpc", "body"),
    [
        ("GetFile", {"fileId": id_json(STUB_SUBMITTED_FILE_ID)}),
        ("ListFiles", {"fileIds": [id_json(STUB_SUBMITTED_FILE_ID)]}),
    ],
    ids=["get", "list"],
)
def test_a_database_outage_is_unavailable_without_its_cause(
    fake_app: FakeApp, rpc: str, body: Json
) -> None:
    client = fake_app(fake_services(files=_UnavailableFiles()))

    assert post(client, f"{_RPC}/{rpc}", body, expect=503) == {
        "code": "unavailable",
        "message": "database is unavailable",
    }
