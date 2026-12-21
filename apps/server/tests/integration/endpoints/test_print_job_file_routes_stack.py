"""A print job's file upload route on the running app, with jobs and file records in Postgres
and bytes in Garage."""

import hashlib
from pathlib import Path

from fastapi.testclient import TestClient
from s3_file_store.s3_file_store import PART_SIZE
from types_boto3_s3.client import S3Client

from api.infrastructure.dev_data import STUB_DRAFT_JOB_ID
from tests.integration.utils.file_store import stored_object_count
from tests.print_jobs import CONTENT, call, file_url, new_draft, upload_slot
from tests.rpc import id_json

DRAFT = {"printJobId": id_json(STUB_DRAFT_JOB_ID)}


def test_bytes_that_do_not_match_are_refused_and_not_stored(
    app_client: TestClient, file_store_client: S3Client, stack_environment: dict[str, str]
) -> None:
    slot = upload_slot(app_client, STUB_DRAFT_JOB_ID)

    response = app_client.put(slot["uploadUrl"], content=CONTENT.lower())

    assert response.status_code == 400
    assert stored_object_count(file_store_client, stack_environment["FILE_STORE_BUCKET"]) == 0
    assert app_client.get(file_url(slot)).status_code == 404


def test_a_submitted_jobs_file_cannot_be_replaced(
    app_client: TestClient, file_store_client: S3Client, stack_environment: dict[str, str]
) -> None:
    slot = upload_slot(app_client, STUB_DRAFT_JOB_ID)
    app_client.put(slot["uploadUrl"], content=CONTENT)
    call(app_client, "SubmitPrintJob", DRAFT)

    assert app_client.put(slot["uploadUrl"], content=CONTENT).status_code == 409

    assert stored_object_count(file_store_client, stack_environment["FILE_STORE_BUCKET"]) == 1
    assert app_client.get(file_url(slot)).content == CONTENT


def test_every_sample_print_gcode_uploads_and_is_stored(
    app_client: TestClient,
    file_store_client: S3Client,
    stack_environment: dict[str, str],
) -> None:
    sample_root = Path(__file__).resolve().parents[5] / "packages" / "sample-prints" / "test"
    sample_files = sorted(sample_root.glob("*/*.gcode"))
    assert sample_files

    for sample in sample_files:
        content = sample.read_bytes()
        assert not content.startswith(b"version https://git-lfs.github.com"), (
            f"{sample} is an LFS pointer; run git lfs pull"
        )
        job_id = new_draft(app_client)
        metadata = {
            "filename": sample.name,
            "sizeBytes": str(len(content)),
            "sha256": hashlib.sha256(content).hexdigest(),
            "fileType": "FILE_TYPE_GCODE",
        }
        slot = call(
            app_client,
            "CreatePrintJobUpload",
            {"printJobId": id_json(job_id), "metadata": metadata},
        )["slot"]

        response = app_client.put(slot["uploadUrl"], content=content)

        assert response.status_code == 204
        assert app_client.get(file_url(slot)).status_code == 200

    assert stored_object_count(file_store_client, stack_environment["FILE_STORE_BUCKET"]) == len(
        sample_files
    )


def test_large_multipart_upload_ending_in_a_nul_is_refused_with_no_object(
    app_client: TestClient,
    file_store_client: S3Client,
    stack_environment: dict[str, str],
) -> None:
    content = b"G28\nG1 X10 Y10\n" + (b"A" * (PART_SIZE + 1024)) + b"\0"
    job_id = new_draft(app_client)
    metadata = {
        "filename": "large.gcode",
        "sizeBytes": str(len(content)),
        "sha256": hashlib.sha256(content).hexdigest(),
        "fileType": "FILE_TYPE_GCODE",
    }
    slot = call(
        app_client,
        "CreatePrintJobUpload",
        {"printJobId": id_json(job_id), "metadata": metadata},
    )["slot"]

    response = app_client.put(slot["uploadUrl"], content=content)

    assert response.status_code == 400
    assert stored_object_count(file_store_client, stack_environment["FILE_STORE_BUCKET"]) == 0
