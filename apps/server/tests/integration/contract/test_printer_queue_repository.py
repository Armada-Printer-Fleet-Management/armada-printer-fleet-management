"""What every PrinterQueueRepository must do, whatever stores the queues. A new adapter joins by
adding its factory to ADAPTERS. A factory is given the test's request, so one that needs a database
can ask for the empty_database fixture."""

from collections.abc import Awaitable, Callable, Iterable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from core_domain.ddd import AlreadyExists, EntityNotFound, InvalidPageToken
from core_domain.ids import PrinterQueueId, UserId
from core_domain.queue import PrinterQueue, PrinterQueueMembership, PrinterQueueRole
from sqlalchemy.ext.asyncio import AsyncConnection

from api.domains.queue.repository import PrinterQueueRepository
from api.infrastructure import printer_queue_sql
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.printer_queue_memory import InMemoryPrinterQueueRepository
from api.infrastructure.printer_queue_sql import SqlPrinterQueueRepository

type Factory = Callable[[pytest.FixtureRequest], PrinterQueueRepository]


def _memory(request: pytest.FixtureRequest) -> PrinterQueueRepository:
    return InMemoryPrinterQueueRepository()


def _sql(request: pytest.FixtureRequest) -> PrinterQueueRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlPrinterQueueRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]
START = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> PrinterQueueRepository:
    factory: Factory = request.param
    return factory(request)


def membership(role: PrinterQueueRole = PrinterQueueRole.MEMBER) -> PrinterQueueMembership:
    return PrinterQueueMembership(UserId.new(), role, START + timedelta(days=30))


def printer_queue(minutes: int = 0, members: int = 2) -> PrinterQueue:
    """A queue with every field set, whose name differs for each minutes."""
    time = START + timedelta(minutes=minutes)
    return PrinterQueue(
        id=PrinterQueueId.new(),
        name=f"Robotics club {minutes}",
        type="club",
        is_active=True,
        requires_approval=False,
        created_at=time,
        updated_at=time,
        description="Parts for the club",
        user_id=UserId.new(),
        max_jobs_per_user=3,
        join_code="ROBO-4KX2",
        memberships=[membership() for _ in range(members)],
    )


def members(printer_queue: PrinterQueue) -> set[PrinterQueueMembership]:
    """Memberships come back in no particular order."""
    return set(printer_queue.memberships)


async def assert_stored(repository: PrinterQueueRepository, expected: PrinterQueue) -> None:
    loaded = await repository.get(expected.id)
    assert members(loaded) == members(expected)
    assert {**vars(loaded), "memberships": None} == {**vars(expected), "memberships": None}


async def test_get_reports_an_unknown_id(repository: PrinterQueueRepository) -> None:
    with pytest.raises(EntityNotFound):
        await repository.get(PrinterQueueId.new())


async def test_save_then_get_round_trips_every_field(repository: PrinterQueueRepository) -> None:
    original = printer_queue()
    await repository.save(original)
    await assert_stored(repository, original)


async def test_unset_fields_stay_unset(repository: PrinterQueueRepository) -> None:
    original = replace(
        printer_queue(members=0), user_id=None, max_jobs_per_user=None, join_code=None
    )
    await repository.save(original)
    await assert_stored(repository, original)


async def test_a_second_save_stores_exactly_the_new_memberships(
    repository: PrinterQueueRepository,
) -> None:
    original = printer_queue(members=2)
    await repository.save(original)
    kept, removed = original.memberships

    changed = replace(
        original,
        updated_at=START + timedelta(hours=1),
        memberships=[replace(kept, role=PrinterQueueRole.MANAGER), membership()],
    )
    await repository.save(changed)

    await assert_stored(repository, changed)
    loaded = await repository.get(original.id)
    assert removed.user_id not in {each.user_id for each in loaded.memberships}


@pytest.mark.parametrize(
    "name", ["Robotics club", "ROBOTICS club"], ids=["same name", "different case"]
)
async def test_a_second_queue_with_a_used_name_is_refused_and_not_stored(
    repository: PrinterQueueRepository, name: str
) -> None:
    await repository.save(replace(printer_queue(), name="Robotics club"))
    duplicate = replace(printer_queue(minutes=1), name=name)

    with pytest.raises(AlreadyExists) as raised:
        await repository.save(duplicate)

    assert raised.value.field == "name"
    with pytest.raises(EntityNotFound):
        await repository.get(duplicate.id)


async def test_a_queue_can_be_saved_again_with_its_own_name(
    repository: PrinterQueueRepository,
) -> None:
    original = printer_queue()
    await repository.save(original)

    changed = replace(original, is_active=False)
    await repository.save(changed)

    await assert_stored(repository, changed)


async def test_page_returns_newest_first_with_memberships(
    repository: PrinterQueueRepository,
) -> None:
    queues = [printer_queue(minutes) for minutes in range(5)]
    for each in queues:
        await repository.save(each)

    first = await repository.page(2, "")
    second = await repository.page(2, first.next_page_token)
    last = await repository.page(2, second.next_page_token)

    paged = [each for page in (first, second, last) for each in page.items]
    assert [each.id for each in paged] == [each.id for each in reversed(queues)]
    assert [members(each) for each in paged] == [members(each) for each in reversed(queues)]
    assert first.next_page_token and second.next_page_token
    assert last.next_page_token == ""


@pytest.mark.parametrize("token", ["not a token", "bm9wZQ==", "%%%"])
async def test_page_rejects_a_token_it_did_not_issue(
    repository: PrinterQueueRepository, token: str
) -> None:
    with pytest.raises(InvalidPageToken):
        await repository.page(10, token)


async def _get(
    repository: PrinterQueueRepository, printer_queue_id: PrinterQueueId
) -> PrinterQueue:
    return await repository.get(printer_queue_id)


async def _first_on_page(
    repository: PrinterQueueRepository, printer_queue_id: PrinterQueueId
) -> PrinterQueue:
    page = await repository.page(10, "")
    return page.items[0]


@pytest.mark.parametrize("read", [_get, _first_on_page], ids=["get", "page"])
async def test_sql_reads_a_queue_and_its_memberships_from_one_moment(
    empty_database: PostgresDatabase,
    monkeypatch: pytest.MonkeyPatch,
    read: Callable[[PrinterQueueRepository, PrinterQueueId], Awaitable[PrinterQueue]],
) -> None:
    """Only the SQL adapter reads the two tables one after the other, so this lands a save
    between them."""
    repository = SqlPrinterQueueRepository(empty_database)
    before = printer_queue()
    await repository.save(before)
    after = replace(
        before,
        name="Renamed",
        memberships=[membership()],
        updated_at=before.updated_at + timedelta(minutes=1),
    )
    # The second read is private to the adapter, and no public seam reaches between the two.
    stored_memberships = printer_queue_sql._stored_memberships  # pyright: ignore[reportPrivateUsage]
    saved = False

    async def save_then_read(
        connection: AsyncConnection, printer_queue_ids: Iterable[PrinterQueueId]
    ) -> dict[UUID, list[PrinterQueueMembership]]:
        nonlocal saved
        if not saved:
            saved = True
            await repository.save(after)
        return await stored_memberships(connection, printer_queue_ids)

    monkeypatch.setattr(printer_queue_sql, "_stored_memberships", save_then_read)
    loaded = await read(repository, before.id)

    assert saved
    assert loaded.name == before.name
    assert members(loaded) == members(before)
