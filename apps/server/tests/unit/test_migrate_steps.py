"""Which steps migrate.py's main runs for each identity backend. Both steps reach other processes,
the database and Keycloak, so each is replaced by a stub that records it ran."""

import pytest

from api.infrastructure.auth.identity_directory_settings import KEYCLOAK_IDENTITY_BACKEND
from migrations import migrate
from migrations.database.postgres import migrate as postgres


@pytest.fixture
def steps(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    ran: list[str] = []
    monkeypatch.setattr(postgres, "main", lambda: ran.append("database"))
    monkeypatch.setitem(
        migrate.IDENTITY_PROVIDER_MIGRATIONS,
        KEYCLOAK_IDENTITY_BACKEND,
        lambda: ran.append("keycloak realm"),
    )
    return ran


def test_a_keycloak_deployment_migrates_the_database_then_the_realm(
    steps: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("IDENTITY_BACKEND", KEYCLOAK_IDENTITY_BACKEND)

    migrate.main()

    assert steps == ["database", "keycloak realm"]


def test_another_identity_backend_migrates_only_the_database(
    steps: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("IDENTITY_BACKEND", "another-provider")

    migrate.main()

    assert steps == ["database"]
