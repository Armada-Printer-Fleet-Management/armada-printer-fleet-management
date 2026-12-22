"""What every AgreementRepository must do, whatever stores the agreements. A new adapter joins by
adding its factory to ADAPTERS. A factory is given the test's request, so one that needs a
database can ask for the empty_database fixture."""

from collections.abc import Callable
from datetime import UTC, date, datetime

import pytest
from core_domain.ids import AgreementId, UserId
from core_domain.legal import Agreement, LegalDocumentKind

from api.domains.legal.repository import AgreementRepository
from api.infrastructure.agreement_memory import InMemoryAgreementRepository
from api.infrastructure.agreement_sql import SqlAgreementRepository
from api.infrastructure.postgres_database import PostgresDatabase

type Factory = Callable[[pytest.FixtureRequest], AgreementRepository]


def _memory(request: pytest.FixtureRequest) -> AgreementRepository:
    return InMemoryAgreementRepository()


def _sql(request: pytest.FixtureRequest) -> AgreementRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlAgreementRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]
ACCEPTED = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> AgreementRepository:
    factory: Factory = request.param
    return factory(request)


def agreement(user_id: UserId) -> Agreement:
    """The user's acceptance of the terms of service."""
    return Agreement(
        AgreementId.new(),
        user_id,
        LegalDocumentKind.TERMS_OF_SERVICE,
        date(2026, 11, 16),
        ACCEPTED,
        ACCEPTED,
    )


async def test_an_added_agreement_is_returned_for_its_user(
    repository: AgreementRepository,
) -> None:
    added = agreement(UserId.new())
    await repository.add(added)

    found = await repository.for_user(added.user_id)

    assert [vars(each) for each in found] == [vars(added)]


async def test_another_users_agreements_are_not_returned(
    repository: AgreementRepository,
) -> None:
    await repository.add(agreement(UserId.new()))

    assert await repository.for_user(UserId.new()) == []
