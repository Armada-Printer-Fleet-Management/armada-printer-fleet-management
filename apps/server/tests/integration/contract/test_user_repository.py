"""What every UserRepository must do, whatever stores the users. A new adapter joins by adding its
factory to ADAPTERS. A factory is given the test's request, so one that needs a database can ask
for the empty_database fixture."""

import asyncio
import base64
from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
import sqlalchemy as sa
from core_domain.auth import User, UserRole, UserStatus, require_an_admin_remains
from core_domain.ddd import AlreadyExists, EntityNotFound, InvalidPageToken, RuleViolation
from core_domain.ids import UserId

from api.domains.auth.repository import UserRepository
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.user_memory import InMemoryUserRepository
from api.infrastructure.user_sql import SqlUserRepository

type Factory = Callable[[pytest.FixtureRequest], UserRepository]


def _memory(request: pytest.FixtureRequest) -> UserRepository:
    return InMemoryUserRepository()


def _sql(request: pytest.FixtureRequest) -> UserRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlUserRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]
START = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> UserRepository:
    factory: Factory = request.param
    return factory(request)


def user(minutes: int = 0) -> User:
    """A guest with every field set."""
    time = START + timedelta(minutes=minutes)
    return User(
        id=UserId.new(),
        identity_provider_ref=str(uuid4()),
        email=f"user{minutes}@example.com",
        first_name="First",
        last_name="Last",
        role=UserRole.GUEST,
        status=UserStatus.SUSPENDED,
        created_at=time,
        updated_at=time,
        expires_at=time + timedelta(days=1),
        last_login_at=time,
        deleted_at=time,
    )


async def saved(repository: UserRepository, count: int) -> list[User]:
    users = [user(minutes) for minutes in range(count)]
    for each in users:
        await repository.save(each)
    return users


async def test_get_reports_an_unknown_id(repository: UserRepository) -> None:
    with pytest.raises(EntityNotFound):
        await repository.get(UserId.new())


async def test_save_then_get_round_trips_every_field(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)
    assert vars(await repository.get(original.id)) == vars(original)


async def test_a_saved_user_is_found_by_identity_provider_ref(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)

    found = await repository.user_by_identity_provider_ref(original.identity_provider_ref)

    assert found is not None
    assert vars(found) == vars(original)


async def test_user_by_identity_provider_ref_finds_nobody_for_an_unknown_ref(
    repository: UserRepository,
) -> None:
    assert await repository.user_by_identity_provider_ref(str(uuid4())) is None


async def test_user_by_identity_provider_ref_picks_the_matching_user_of_several(
    repository: UserRepository,
) -> None:
    users = await saved(repository, 3)
    wanted = users[1]

    found = await repository.user_by_identity_provider_ref(wanted.identity_provider_ref)

    assert found is not None
    assert found.id == wanted.id


async def test_a_second_save_overwrites_the_first(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)

    loaded = await repository.get(original.id)
    loaded.first_name = "Changed"
    await repository.save(loaded)

    assert (await repository.get(original.id)).first_name == "Changed"


async def test_page_returns_newest_first_and_ends_with_an_empty_token(
    repository: UserRepository,
) -> None:
    users = await saved(repository, 5)

    first = await repository.page(2, "")
    second = await repository.page(2, first.next_page_token)
    last = await repository.page(2, second.next_page_token)

    paged = [each.id for page in (first, second, last) for each in page.items]
    assert paged == [each.id for each in reversed(users)]
    assert first.next_page_token and second.next_page_token
    assert last.next_page_token == ""


@pytest.mark.parametrize(
    "token",
    [
        "not a token",
        "bm9wZQ==",
        "%%%",
        # A timestamp with no UTC offset.
        base64.urlsafe_b64encode(f"2026-10-01T09:00:00|{uuid4()}".encode()).decode(),
    ],
)
async def test_page_rejects_a_token_it_did_not_issue(
    repository: UserRepository, token: str
) -> None:
    with pytest.raises(InvalidPageToken):
        await repository.page(10, token)


async def test_a_duplicate_email_is_refused_and_not_stored(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)
    duplicate = user()
    duplicate.email = original.email

    with pytest.raises(AlreadyExists) as raised:
        await repository.save(duplicate)

    assert raised.value.field == "email"
    with pytest.raises(EntityNotFound):
        await repository.get(duplicate.id)


async def test_a_duplicate_identity_provider_ref_is_refused_and_not_stored(
    repository: UserRepository,
) -> None:
    original = user()
    await repository.save(original)
    duplicate = user(minutes=1)
    duplicate.identity_provider_ref = original.identity_provider_ref

    with pytest.raises(AlreadyExists) as raised:
        await repository.save(duplicate)

    assert raised.value.field == "identity provider reference"
    with pytest.raises(EntityNotFound):
        await repository.get(duplicate.id)


async def test_a_user_can_be_saved_again_with_its_own_email(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)

    await repository.save(original)

    assert vars(await repository.get(original.id)) == vars(original)


async def test_a_refused_checked_save_stores_nothing(repository: UserRepository) -> None:
    original = user()
    await repository.save(original)
    changed = await repository.get(original.id)
    changed.first_name = "Changed"

    def refuse(other_active_admins: int) -> None:
        raise RuleViolation("refused")

    with pytest.raises(RuleViolation):
        await repository.save_with_admin_count(changed, refuse)

    assert vars(await repository.get(original.id)) == vars(original)


def admin(minutes: int) -> User:
    return replace(
        user(minutes),
        role=UserRole.ADMIN,
        status=UserStatus.ACTIVE,
        expires_at=None,
        deleted_at=None,
    )


async def _until_queries_wait_on_locks(database: PostgresDatabase, count: int) -> None:
    async def waiting() -> int:
        async with database.engine().connect() as connection:
            result = await connection.execute(
                sa.text(
                    "SELECT count(*) FROM pg_stat_activity"
                    " WHERE wait_event_type = 'Lock' AND datname = current_database()"
                )
            )
            return result.scalar_one()

    async with asyncio.timeout(10):
        while await waiting() < count:
            await asyncio.sleep(0.05)


async def test_concurrent_checked_saves_see_each_others_result(
    empty_database: PostgresDatabase,
) -> None:
    """Two admins demote each other at the same moment. Postgres only. The test holds the admin
    rows until both saves wait on them, so they are certain to overlap; without the adapter's lock
    neither would wait, and both counts would see the other admin still active."""
    repository = SqlUserRepository(empty_database)
    admins = [admin(0), admin(1)]
    for each in admins:
        await repository.save(each)

    async def demote(each: User) -> None:
        each.change_role(UserRole.STAFF, None, START)
        await repository.save_with_admin_count(
            each, lambda others: require_an_admin_remains(True, each, others)
        )

    async with empty_database.engine().connect() as holder:
        await holder.execute(sa.text("SELECT id FROM users FOR UPDATE"))
        saves = asyncio.gather(*(demote(each) for each in admins), return_exceptions=True)
        await _until_queries_wait_on_locks(empty_database, 2)
        await holder.rollback()
    results = await saves

    assert results.count(None) == 1
    assert sum(isinstance(result, RuleViolation) for result in results) == 1
    assert await repository.other_active_admins(UserId.new()) == 1
