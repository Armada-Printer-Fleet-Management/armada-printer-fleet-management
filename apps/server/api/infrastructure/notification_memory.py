# Keeps notifications in process memory, for tests that need a NotificationRepository without
# Postgres. The server uses SqlNotificationRepository.
from collections.abc import Iterable
from dataclasses import replace

from core_domain.ddd import AlreadyExists, EntityNotFound
from core_domain.ids import NotificationId
from core_domain.notification import Notification

from api.domains.notification.repository import NotificationRepository

# What a notification is never changes after it is stored, as in SqlNotificationRepository.
_INSERT_ONLY = ("user_id", "type", "channel", "subject", "body", "print_job_id", "dedupe_key")


class InMemoryNotificationRepository(NotificationRepository):
    def __init__(self, notifications: Iterable[Notification] = ()) -> None:
        self._notifications = {n.id: n for n in notifications}

    async def get(self, entity_id: NotificationId) -> Notification:
        if entity_id not in self._notifications:
            raise EntityNotFound(entity_id)
        return replace(self._notifications[entity_id])

    async def save(self, entity: Notification) -> None:
        stored = self._notifications.get(entity.id)
        if stored is not None:
            entity = replace(entity, **{field: getattr(stored, field) for field in _INSERT_ONLY})
        self._refuse_a_duplicate(entity)
        self._notifications[entity.id] = replace(entity)

    async def add(self, notification: Notification) -> None:
        self._refuse_a_duplicate(notification)
        self._notifications[notification.id] = replace(notification)

    def _refuse_a_duplicate(self, notification: Notification) -> None:
        for other in self._notifications.values():
            if other.id != notification.id and other.dedupe_key == notification.dedupe_key:
                raise AlreadyExists("notification", "dedupe_key")
