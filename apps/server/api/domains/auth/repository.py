from abc import abstractmethod
from collections.abc import Callable

from core_domain.auth import User
from core_domain.ddd import AbstractAsyncRepository, Page
from core_domain.ids import UserId


class UserRepository(AbstractAsyncRepository[UserId, User]):
    """Where the server keeps users. Implementations live in api/infrastructure, and each must
    pass tests/integration/contract/test_user_repository.py. A save raises AlreadyExists when
    another user already has the email or the identity provider subject."""

    @abstractmethod
    async def page(self, page_size: int, page_token: str) -> Page[User]:
        """Newest first. An empty token starts at the first page. Raises InvalidPageToken for a
        token this repository did not issue."""

    @abstractmethod
    async def user_by_identity_provider_ref(self, identity_provider_ref: str) -> User | None:
        """The user the identity provider knows by this subject, or None if there is none."""

    @abstractmethod
    async def other_active_admins(self, user_id: UserId) -> int:
        """How many active admins there are besides this user."""

    @abstractmethod
    async def save_with_admin_count(self, entity: User, check: Callable[[int], None]) -> None:
        """Saves as save does, first calling check with other_active_admins for this user, counted
        in the same transaction with every active admin held until it ends. Concurrent saves that
        each take away an admin therefore see each other's result. If check raises, nothing is
        saved."""
