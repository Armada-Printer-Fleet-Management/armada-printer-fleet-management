"""What every NotificationRepository must do, whatever stores the records. A new adapter joins by
adding its factory to ADAPTERS. A factory is given the test's request, so one that needs a database
can ask for the empty_database fixture."""

from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from core_domain.ddd import AlreadyExists, EntityNotFound
from core_domain.ids import NotificationId, PrintJobId, UserId
from core_domain.notification import Notification, NotificationStatus, NotificationType

from api.domains.notification.repository import NotificationRepository
from api.infrastructure.notification_memory import InMemoryNotificationRepository
from api.infrastructure.notification_sql import SqlNotificationRepository
from api.infrastructure.postgres_database import PostgresDatabase

type Factory = Callable[[pytest.FixtureRequest], NotificationRepository]


def _memory(request: pytest.FixtureRequest) -> NotificationRepository:
    return InMemoryNotificationRepository()


def _sql(request: pytest.FixtureRequest) -> NotificationRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlNotificationRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]
NOW = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
LATER = NOW + timedelta(minutes=5)


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> NotificationRepository:
    factory: Factory = request.param
    return factory(request)


def notification(dedupe_key: str = "job:1:ready") -> Notification:
    return Notification.create_email(
        UserId.new(),
        NotificationType.JOB_STATUS,
        "Your print is ready",
        "Collect it from the lab.",
        dedupe_key,
        NOW,
        PrintJobId.new(),
    )


async def test_get_reports_an_unknown_id(repository: NotificationRepository) -> None:
    with pytest.raises(EntityNotFound):
        await repository.get(NotificationId.new())


async def test_add_then_get_round_trips_every_field(repository: NotificationRepository) -> None:
    stored = notification()
    stored.mark_submitted(LATER)
    await repository.add(stored)

    assert vars(await repository.get(stored.id)) == vars(stored)


async def test_save_changes_the_status_but_never_what_the_notification_is(
    repository: NotificationRepository,
) -> None:
    stored = notification()
    await repository.add(stored)
    changed = replace(stored, subject="Something else", body="Other", dedupe_key="other:key")
    changed.mark_submitted(LATER)

    await repository.save(changed)

    loaded = await repository.get(stored.id)
    assert (loaded.status, loaded.sent_at, loaded.updated_at) == (
        NotificationStatus.SUBMITTED,
        LATER,
        LATER,
    )
    assert (loaded.subject, loaded.body, loaded.dedupe_key) == (
        stored.subject,
        stored.body,
        stored.dedupe_key,
    )


async def test_a_duplicate_dedupe_key_is_refused_and_not_stored(
    repository: NotificationRepository,
) -> None:
    await repository.add(notification())
    duplicate = notification()

    with pytest.raises(AlreadyExists) as raised:
        await repository.add(duplicate)

    assert raised.value.field == "dedupe_key"
    with pytest.raises(EntityNotFound):
        await repository.get(duplicate.id)
