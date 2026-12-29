from collections.abc import Awaitable, Callable
from contextlib import suppress
from datetime import datetime

from core_domain.auth import User, UserRole, require_an_admin_remains
from core_domain.ddd import (
    Page,
    Service,
    Unavailable,
    ValueNotFound,
    change_async,
)
from core_domain.ids import UserId

from api.common.paging import PageSizes
from api.domains.auth.accounts import IdentityAccounts
from api.domains.auth.repository import UserRepository

PAGE_SIZES = PageSizes(default=50, maximum=100)
# Refuses the change being applied if it would leave no active admin.
type AdminCheck = Callable[[], Awaitable[None]]


class UserService(Service[UserRepository]):
    def __init__(
        self,
        repository: UserRepository,
        accounts: IdentityAccounts,
        clock: Callable[[], datetime],
    ) -> None:
        super().__init__(repository)
        self._accounts = accounts
        self._clock = clock

    async def user(self, user_id: UserId) -> User:
        return await self._repository.get(user_id)

    async def user_by_identity_provider_ref(self, identity_provider_ref: str) -> User:
        user = await self._repository.user_by_identity_provider_ref(identity_provider_ref)
        if user is None:
            raise ValueNotFound("user", "identity provider reference")
        return user

    async def page(self, page_size: int, page_token: str) -> Page[User]:
        """Every user, deleted ones included, newest first."""
        return await self._repository.page(PAGE_SIZES.size(page_size), page_token)

    async def suspend(self, user_id: UserId) -> User:
        return await self._transition(user_id, User.suspend)

    async def activate(self, user_id: UserId) -> User:
        return await self._transition(user_id, User.activate)

    async def delete(self, user_id: UserId) -> User:
        return await self._transition(user_id, User.delete)

    async def _transition(self, user_id: UserId, rule: Callable[[User, datetime], None]) -> User:
        """Applies a status rule and keeps the account's sign-in in step: enabled exactly while
        the user is active. The rule runs first, so a refused change never reaches the identity
        provider. If the user then cannot be saved, the account goes back to how it was."""
        now = self._clock()
        # The account and whether it could sign in before the change, once its access changed.
        restore: tuple[str, bool] | None = None

        async def apply(user: User, an_admin_remains: AdminCheck) -> None:
            nonlocal restore
            could_sign_in = user.can_sign_in()
            rule(user, now)
            await an_admin_remains()
            await self._set_access(user.identity_provider_ref, user.can_sign_in())
            restore = (user.identity_provider_ref, could_sign_in)

        try:
            return await self._change_unless_last_admin(user_id, apply)
        except Exception:
            if restore is not None:
                # The original error is the one to report; a failed restore is logged by the
                # adapter.
                with suppress(Unavailable):
                    await self._set_access(*restore)
            raise

    async def update_details(
        self, user_id: UserId, first_name: str | None, last_name: str | None
    ) -> User:
        """Changes the given names, and the account's to match. The rule runs first, so a refused
        change never reaches the identity provider. If the user then cannot be saved, the account
        goes back to how it was."""
        now = self._clock()
        # The account and its names before the change, once it was asked to change.
        restore: tuple[str, str, str] | None = None

        async def apply(user: User) -> None:
            nonlocal restore
            previous = (user.identity_provider_ref, user.first_name, user.last_name)
            user.update_details(first_name, last_name, now)
            # Recorded before the call, so a failure part way is still undone. Putting back names
            # that never changed is harmless.
            restore = previous
            await self._accounts.update(user.identity_provider_ref, user.first_name, user.last_name)

        try:
            return await change_async(self._repository, user_id, apply)
        except Exception:
            if restore is not None:
                # The original error is the one to report; a failed restore is logged by the
                # adapter.
                with suppress(Unavailable):
                    await self._accounts.update(*restore)
            raise

    async def change_role(
        self, user_id: UserId, role: UserRole, expires_at: datetime | None
    ) -> User:
        """Gives the user a new role, and the account they sign in with the same one, ending its
        sessions so the next sign-in carries it. The rule runs first, so a refused change never
        reaches the identity provider. If the user then cannot be saved, the account's role goes
        back to how it was."""
        now = self._clock()
        # The account, its role before the change and the role it was given, once it was asked.
        restore: tuple[str, UserRole, UserRole] | None = None

        async def apply(user: User, an_admin_remains: AdminCheck) -> None:
            nonlocal restore
            previous_role = user.role
            user.change_role(role, expires_at, now)
            await an_admin_remains()
            # Recorded before the call, so a failure after the swap, such as ending the sessions,
            # is still undone. Swapping back roles that were never swapped is harmless.
            restore = (user.identity_provider_ref, previous_role, role)
            await self._accounts.set_role(user.identity_provider_ref, role, previous_role)

        try:
            return await self._change_unless_last_admin(user_id, apply)
        except Exception:
            if restore is not None:
                # The original error is the one to report; a failed restore is logged by the
                # adapter.
                with suppress(Unavailable):
                    await self._accounts.set_role(*restore)
            raise

    async def _change_unless_last_admin(
        self, user_id: UserId, apply: Callable[[User, AdminCheck], Awaitable[None]]
    ) -> User:
        """change_async for a change that may take away the user's admin access, refused if it
        would leave no active admin. apply calls the check it is handed after the entity's rule and
        before the identity provider, so a refusal usually never reaches it. The save checks again
        with the admins held, so two admins removing each other at once cannot both succeed."""
        was_active_admin = False

        async def rule(user: User) -> None:
            nonlocal was_active_admin
            was_active_admin = user.is_active_admin()

            async def an_admin_remains() -> None:
                if was_active_admin:
                    others = await self._repository.other_active_admins(user_id)
                    require_an_admin_remains(was_active_admin, user, others)

            await apply(user, an_admin_remains)

        async def save(user: User) -> None:
            await self._repository.save_with_admin_count(
                user, lambda others: require_an_admin_remains(was_active_admin, user, others)
            )

        return await change_async(self._repository, user_id, rule, save)

    async def _set_access(self, identity_provider_ref: str, can_sign_in: bool) -> None:
        """Enables or disables the account. Both are idempotent, so setting an account already
        in step is harmless."""
        if can_sign_in:
            await self._accounts.enable(identity_provider_ref)
        else:
            await self._accounts.disable(identity_provider_ref)

    async def create(
        self,
        email: str,
        first_name: str,
        last_name: str,
        role: UserRole,
        expires_at: datetime | None,
    ) -> User:
        """A new user and the account they sign in with. The user's rules are checked first, so a
        refused user never reaches the identity provider, and both get the same normalised email.
        The account comes next, because the user is linked to it by its reference. If the user
        then cannot be saved, the account is removed again, so a failure leaves neither."""
        now = self._clock()
        email = User.check_new(email, first_name, last_name, role, expires_at, now)
        identity_provider_ref = await self._accounts.create(email, first_name, last_name, role)
        try:
            user = User.create(
                identity_provider_ref, email, first_name, last_name, role, expires_at, now
            )
            await self._repository.save(user)
        except Exception:
            # The original error is the one to report. A removal that fails is logged by the
            # adapter, and leaves an account with no user, which is harmless until reused.
            with suppress(Unavailable):
                await self._accounts.delete(identity_provider_ref)
            raise
        return user
