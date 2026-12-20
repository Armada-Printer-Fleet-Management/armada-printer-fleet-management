from abc import abstractmethod

from core_domain.ddd import AbstractAsyncRepository
from core_domain.ids import NotificationId
from core_domain.notification import Notification


class NotificationRepository(AbstractAsyncRepository[NotificationId, Notification]):
    """Where the server keeps notifications. Implementations live in api/infrastructure."""

    @abstractmethod
    async def add(self, notification: Notification) -> None:
        """Stores a new notification. Raises AlreadyExists if one with the same dedupe key is
        stored, so the same event never notifies twice."""
