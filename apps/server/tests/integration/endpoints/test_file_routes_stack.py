"""The file routes on the running app, storing records in Postgres and bytes in Garage."""

import pytest
from core_domain.auth import User
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine

from api.common.settings import database_url
from api.infrastructure.dev_data import STUB_DRAFT_JOB_ID, STUB_STAFF_ID
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.user_sql import SqlUserRepository
from tests.fake_app import on_app_loop
from tests.print_jobs import CONTENT, METADATA, file_url, upload_slot
from tests.sign_in import another_student, seeded_user, sign_in


def test_an_uploaded_file_downloads_with_its_name_and_size(app_client: TestClient) -> None:
    slot = upload_slot(app_client, STUB_DRAFT_JOB_ID)

    assert app_client.put(slot["uploadUrl"], content=CONTENT).status_code == 204
    response = app_client.get(file_url(slot))

    assert response.status_code == 200
    assert response.content == CONTENT
    assert response.headers["content-length"] == str(len(CONTENT))
    assert response.headers["content-disposition"] == (
        f"attachment; filename*=UTF-8''{METADATA['filename']}"
    )


@pytest.fixture
def other_student(app_client: TestClient) -> User:
    """A second student, stored in the stack's database."""
    student = another_student()

    async def save() -> None:
        async with PostgresDatabase(lambda: create_async_engine(database_url())) as database:
            await SqlUserRepository(database).save(student)

    on_app_loop(app_client, save)
    return student


def test_a_students_file_downloads_for_staff_but_not_another_student(
    app_client: TestClient, other_student: User
) -> None:
    slot = upload_slot(app_client, STUB_DRAFT_JOB_ID)
    assert app_client.put(slot["uploadUrl"], content=CONTENT).status_code == 204

    sign_in(app_client, other_student.identity_provider_ref)
    assert app_client.get(file_url(slot)).status_code == 404

    sign_in(app_client, seeded_user(STUB_STAFF_ID).identity_provider_ref)
    response = app_client.get(file_url(slot))
    assert response.status_code == 200
    assert response.content == CONTENT
