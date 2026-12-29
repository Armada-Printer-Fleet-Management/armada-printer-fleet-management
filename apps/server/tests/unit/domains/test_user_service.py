from collections.abc import AsyncIterator, Awaitable, Callable

import pytest
from core_domain.auth import User, UserRole, UserStatus
from core_domain.ddd import (
    AlreadyExists,
    EntityNotFound,
    RuleViolation,
    Unavailable,
    ValueNotFound,
)
from core_domain.ids import UserId

from api.domains.auth.service import PAGE_SIZES, UserService
from api.infrastructure.auth.identity_directory_accounts import IdentityDirectoryAccounts
from api.infrastructure.dev_data import STUB_STAFF_ID, stub_users
from api.infrastructure.user_memory import InMemoryUserRepository
from tests.fakes import MemoryIdentityDirectory
from tests.samples import NOW

SEEDED_STAFF = next(user for user in stub_users() if user.id == STUB_STAFF_ID)
# A seeded user's email, so the database refuses it while the directory has no account.
SEEDED_EMAIL = SEEDED_STAFF.email


@pytest.fixture
def directory() -> MemoryIdentityDirectory:
    return MemoryIdentityDirectory()


@pytest.fixture
async def service(directory: MemoryIdentityDirectory) -> AsyncIterator[UserService]:
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        yield UserService(InMemoryUserRepository(stub_users()), accounts, clock=lambda: NOW)


async def test_user_reports_an_unknown_id(service: UserService) -> None:
    with pytest.raises(EntityNotFound):
        await service.user(UserId.new())


async def test_user_by_identity_provider_ref_finds_the_user(service: UserService) -> None:
    user = await service.user_by_identity_provider_ref(SEEDED_STAFF.identity_provider_ref)

    assert user.id == STUB_STAFF_ID


async def test_user_by_identity_provider_ref_reports_an_unknown_ref(service: UserService) -> None:
    with pytest.raises(ValueNotFound):
        await service.user_by_identity_provider_ref("unknown-ref")


# Creating a user


async def create(
    service: UserService,
    email: str = "new@example.com",
    role: UserRole = UserRole.STUDENT,
) -> User:
    return await service.create(email, "First", "Last", role, None)


async def test_create_saves_an_active_user_linked_to_a_new_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)

    assert user.status is UserStatus.ACTIVE
    assert list(directory.accounts) == [user.identity_provider_ref]
    assert await service.user(user.id) == user


async def test_the_account_gets_the_same_normalised_email_as_the_user(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service, email="  New.Person@Example.COM ")

    assert user.email == "new.person@example.com"
    assert directory.accounts[user.identity_provider_ref].email == user.email


async def test_a_user_the_rules_refuse_leaves_no_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    with pytest.raises(RuleViolation):
        await create(service, role=UserRole.GUEST)

    assert directory.accounts == {}


class _UnavailableSave(InMemoryUserRepository):
    async def save(self, entity: User) -> None:
        raise Unavailable("database")


async def test_a_duplicate_email_in_the_database_leaves_no_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    with pytest.raises(AlreadyExists):
        await create(service, email=SEEDED_EMAIL)

    assert directory.accounts == {}


async def test_a_save_outage_leaves_no_account(directory: MemoryIdentityDirectory) -> None:
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(_UnavailableSave(), accounts, clock=lambda: NOW)

        with pytest.raises(Unavailable, match="database"):
            await create(service)

    assert directory.accounts == {}


class _SaveThatBreaksTheDirectory(InMemoryUserRepository):
    """Refuses the save, and takes the directory down first, so removing the account fails too."""

    def __init__(self, directory: MemoryIdentityDirectory) -> None:
        super().__init__()
        self._directory = directory

    async def save(self, entity: User) -> None:
        self._directory.healthy = False
        raise AlreadyExists("user", "email")


async def test_a_failed_account_removal_still_reports_the_original_error(
    directory: MemoryIdentityDirectory,
) -> None:
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(_SaveThatBreaksTheDirectory(directory), accounts, lambda: NOW)

        with pytest.raises(AlreadyExists):
            await create(service)


# Suspending, activating and deleting a user


async def test_suspend_disables_the_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)

    suspended = await service.suspend(user.id)

    assert suspended.status is UserStatus.SUSPENDED
    assert await service.user(user.id) == suspended
    assert directory.disabled == {user.identity_provider_ref}


async def test_delete_disables_the_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)

    deleted = await service.delete(user.id)

    assert deleted.status is UserStatus.DELETED
    assert deleted.deleted_at == NOW
    assert directory.disabled == {user.identity_provider_ref}


@pytest.mark.parametrize("hide", [UserService.suspend, UserService.delete])
async def test_activate_enables_the_account(
    service: UserService,
    directory: MemoryIdentityDirectory,
    hide: Callable[[UserService, UserId], Awaitable[User]],
) -> None:
    user = await create(service)
    await hide(service, user.id)

    activated = await service.activate(user.id)

    assert activated.status is UserStatus.ACTIVE
    assert activated.deleted_at is None
    assert directory.disabled == set()


async def test_deleting_a_suspended_user_keeps_the_account_disabled(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)
    await service.suspend(user.id)

    await service.delete(user.id)

    assert directory.disabled == {user.identity_provider_ref}


async def test_a_refused_transition_changes_neither_user_nor_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)

    with pytest.raises(RuleViolation):
        await service.activate(user.id)

    assert await service.user(user.id) == user
    assert directory.disabled == set()


@pytest.mark.parametrize(
    "transition", [UserService.suspend, UserService.activate, UserService.delete]
)
async def test_a_transition_reports_an_unknown_id(
    service: UserService, transition: Callable[[UserService, UserId], Awaitable[User]]
) -> None:
    with pytest.raises(EntityNotFound):
        await transition(service, UserId.new())


async def test_an_unreachable_directory_leaves_the_user_unchanged(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)
    directory.healthy = False

    with pytest.raises(Unavailable, match="identity provider"):
        await service.suspend(user.id)

    assert await service.user(user.id) == user


class _SwitchableSave(InMemoryUserRepository):
    """Saves until `fail` is set, then refuses every save as an outage."""

    fail = False

    async def save(self, entity: User) -> None:
        if self.fail:
            raise Unavailable("database")
        await super().save(entity)


@pytest.mark.parametrize(
    ("setup", "transition", "disabled_after"),
    [
        (None, UserService.suspend, False),
        (None, UserService.delete, False),
        (UserService.suspend, UserService.activate, True),
    ],
    ids=["suspend", "delete", "activate"],
)
async def test_a_failed_save_puts_the_account_back_as_it_was(
    directory: MemoryIdentityDirectory,
    setup: Callable[[UserService, UserId], Awaitable[User]] | None,
    transition: Callable[[UserService, UserId], Awaitable[User]],
    disabled_after: bool,
) -> None:
    repository = _SwitchableSave()
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(repository, accounts, clock=lambda: NOW)
        user = await create(service)
        if setup is not None:
            await setup(service, user.id)
        before = await service.user(user.id)
        repository.fail = True

        with pytest.raises(Unavailable, match="database"):
            await transition(service, user.id)

        assert await service.user(user.id) == before
    assert (user.identity_provider_ref in directory.disabled) is disabled_after


# Changing a user's role


async def test_change_role_gives_the_account_the_role_and_ends_its_sessions(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service, role=UserRole.STUDENT)

    changed = await service.change_role(user.id, UserRole.STAFF, None)

    assert changed.role is UserRole.STAFF
    assert await service.user(user.id) == changed
    assert directory.accounts[user.identity_provider_ref].role == "staff"
    assert directory.sessions_ended == {user.identity_provider_ref}


async def test_a_refused_role_change_changes_neither_user_nor_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service, role=UserRole.STUDENT)

    with pytest.raises(RuleViolation):
        await service.change_role(user.id, UserRole.STUDENT, None)

    assert await service.user(user.id) == user
    assert directory.accounts[user.identity_provider_ref].role == "student"
    assert directory.sessions_ended == set()


async def test_an_unreachable_directory_leaves_the_role_unchanged(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service, role=UserRole.STUDENT)
    directory.healthy = False

    with pytest.raises(Unavailable, match="identity provider"):
        await service.change_role(user.id, UserRole.STAFF, None)

    assert await service.user(user.id) == user


async def test_a_failed_save_puts_the_accounts_role_back(
    directory: MemoryIdentityDirectory,
) -> None:
    repository = _SwitchableSave()
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(repository, accounts, clock=lambda: NOW)
        user = await create(service, role=UserRole.STUDENT)
        repository.fail = True

        with pytest.raises(Unavailable, match="database"):
            await service.change_role(user.id, UserRole.STAFF, None)

        assert await service.user(user.id) == user
    assert directory.accounts[user.identity_provider_ref].role == "student"


# Keeping an active admin

# Each takes an active admin's admin access away.
_ADMIN_REMOVALS: list[Callable[[UserService, UserId], Awaitable[User]]] = [
    lambda service, user_id: service.change_role(user_id, UserRole.STAFF, None),
    UserService.suspend,
    UserService.delete,
]
_ADMIN_REMOVAL_IDS = ["demote", "suspend", "delete"]


@pytest.fixture
async def unseeded(directory: MemoryIdentityDirectory) -> AsyncIterator[UserService]:
    """Over no seeded users, so the first admin it creates is the only one."""
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        yield UserService(InMemoryUserRepository(), accounts, clock=lambda: NOW)


@pytest.mark.parametrize("removal", _ADMIN_REMOVALS, ids=_ADMIN_REMOVAL_IDS)
async def test_the_last_active_admin_cannot_lose_admin_access(
    unseeded: UserService, removal: Callable[[UserService, UserId], Awaitable[User]]
) -> None:
    admin = await create(unseeded, role=UserRole.ADMIN)

    with pytest.raises(RuleViolation, match="last active admin"):
        await removal(unseeded, admin.id)

    assert await unseeded.user(admin.id) == admin


@pytest.mark.parametrize("removal", _ADMIN_REMOVALS, ids=_ADMIN_REMOVAL_IDS)
async def test_refusing_the_last_admin_leaves_their_account_untouched(
    unseeded: UserService,
    directory: MemoryIdentityDirectory,
    removal: Callable[[UserService, UserId], Awaitable[User]],
) -> None:
    admin = await create(unseeded, role=UserRole.ADMIN)

    with pytest.raises(RuleViolation):
        await removal(unseeded, admin.id)

    assert directory.accounts[admin.identity_provider_ref].role == "admin"
    assert directory.disabled == set()
    assert directory.sessions_ended == set()


class _OtherAdminDemotedBeforeSave(InMemoryUserRepository):
    """Demotes another admin just before a checked save, as a change saved at the same moment
    would, so the early count still sees two admins and the save sees one."""

    other_admin: UserId | None = None

    async def save_with_admin_count(self, entity: User, check: Callable[[int], None]) -> None:
        if self.other_admin is not None:
            other = await self.get(self.other_admin)
            other.change_role(UserRole.STAFF, None, NOW)
            await self.save(other)
        await super().save_with_admin_count(entity, check)


@pytest.mark.parametrize("removal", _ADMIN_REMOVALS, ids=_ADMIN_REMOVAL_IDS)
async def test_a_refusal_at_save_puts_the_account_back(
    directory: MemoryIdentityDirectory,
    removal: Callable[[UserService, UserId], Awaitable[User]],
) -> None:
    repository = _OtherAdminDemotedBeforeSave()
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(repository, accounts, clock=lambda: NOW)
        admin = await create(service, email="first@example.com", role=UserRole.ADMIN)
        other = await create(service, email="second@example.com", role=UserRole.ADMIN)
        repository.other_admin = other.id

        with pytest.raises(RuleViolation, match="last active admin"):
            await removal(service, admin.id)

        assert await service.user(admin.id) == admin
    assert directory.accounts[admin.identity_provider_ref].role == "admin"
    assert admin.identity_provider_ref not in directory.disabled


# Updating a user's details


async def test_update_details_changes_the_user_and_the_account(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)

    updated = await service.update_details(user.id, "New", None)

    assert (updated.email, updated.first_name, updated.last_name) == (user.email, "New", "Last")
    assert await service.user(user.id) == updated
    account = directory.accounts[user.identity_provider_ref]
    assert (account.email, account.first_name, account.last_name) == (user.email, "New", "Last")


async def test_an_unreachable_directory_leaves_the_details_unchanged(
    service: UserService, directory: MemoryIdentityDirectory
) -> None:
    user = await create(service)
    directory.healthy = False

    with pytest.raises(Unavailable, match="identity provider"):
        await service.update_details(user.id, "New", None)

    assert await service.user(user.id) == user


async def test_a_failed_save_puts_the_accounts_names_back(
    directory: MemoryIdentityDirectory,
) -> None:
    repository = _SwitchableSave()
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(repository, accounts, clock=lambda: NOW)
        user = await create(service)
        repository.fail = True

        with pytest.raises(Unavailable, match="database"):
            await service.update_details(user.id, "New", "Name")

        assert await service.user(user.id) == user
    account = directory.accounts[user.identity_provider_ref]
    assert (account.first_name, account.last_name) == (user.first_name, user.last_name)


# Listing users


@pytest.mark.parametrize(
    ("requested", "applied"),
    [(0, PAGE_SIZES.default), (2, 2), (PAGE_SIZES.maximum + 1, PAGE_SIZES.maximum)],
)
async def test_page_applies_the_default_and_the_cap(
    directory: MemoryIdentityDirectory, requested: int, applied: int
) -> None:
    users = [
        User.create(
            f"ref-{n}", f"user-{n}@example.com", "First", "Last", UserRole.STUDENT, None, NOW
        )
        for n in range(PAGE_SIZES.maximum + 1)
    ]
    async with IdentityDirectoryAccounts(lambda: directory) as accounts:
        service = UserService(InMemoryUserRepository(users), accounts, clock=lambda: NOW)

        assert len((await service.page(requested, "")).items) == applied
