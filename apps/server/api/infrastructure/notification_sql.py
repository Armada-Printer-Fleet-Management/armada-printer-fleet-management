import sqlalchemy as sa
from core_domain.ddd import EntityNotFound
from core_domain.ids import NotificationId, PrintJobId, UserId
from core_domain.notification import Notification

from api.domains.notification.repository import NotificationRepository
from api.infrastructure.enum_ids import (
    NOTIFICATION_CHANNEL_IDS,
    NOTIFICATION_STATUS_IDS,
    NOTIFICATION_TYPE_IDS,
    by_stored_id,
)
from api.infrastructure.sql_repository import SqlRepository, UniqueFields

_TYPE = by_stored_id(NOTIFICATION_TYPE_IDS)
_CHANNEL = by_stored_id(NOTIFICATION_CHANNEL_IDS)
_STATUS = by_stored_id(NOTIFICATION_STATUS_IDS)
# Postgres's default name for the table's unique constraint.
_UNIQUE: UniqueFields = {"notifications_dedupe_key_key": ("notification", "dedupe_key")}

_notifications = sa.Table(
    "notifications",
    sa.MetaData(),
    sa.Column("id", sa.Uuid(), primary_key=True),
    sa.Column("user_id", sa.Uuid(), nullable=False),
    sa.Column("type", sa.Uuid(), nullable=False),
    sa.Column("channel", sa.Uuid(), nullable=False),
    sa.Column("subject", sa.Text(), nullable=False),
    sa.Column("body", sa.Text(), nullable=False),
    sa.Column("print_job_id", sa.Uuid(), nullable=True),
    sa.Column("dedupe_key", sa.Text(), nullable=False),
    sa.Column("status", sa.Uuid(), nullable=False),
    sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
)
# What a notification is never changes after it is stored; only how far it got does.
_INSERT_ONLY = ("user_id", "type", "channel", "subject", "body", "print_job_id", "dedupe_key")


def _row(notification: Notification) -> dict[str, object]:
    return {
        "id": notification.id.value,
        "user_id": notification.user_id.value,
        "type": NOTIFICATION_TYPE_IDS[notification.type],
        "channel": NOTIFICATION_CHANNEL_IDS[notification.channel],
        "subject": notification.subject,
        "body": notification.body,
        "print_job_id": notification.print_job_id.value if notification.print_job_id else None,
        "dedupe_key": notification.dedupe_key,
        "status": NOTIFICATION_STATUS_IDS[notification.status],
        "sent_at": notification.sent_at,
        "read_at": notification.read_at,
        "created_at": notification.created_at,
        "updated_at": notification.updated_at,
    }


def _notification(row: sa.RowMapping) -> Notification:
    print_job_id = row["print_job_id"]
    return Notification(
        id=NotificationId(row["id"]),
        user_id=UserId(row["user_id"]),
        type=_TYPE[row["type"]],
        channel=_CHANNEL[row["channel"]],
        subject=row["subject"],
        body=row["body"],
        print_job_id=PrintJobId(print_job_id) if print_job_id is not None else None,
        dedupe_key=row["dedupe_key"],
        status=_STATUS[row["status"]],
        sent_at=row["sent_at"],
        read_at=row["read_at"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


class SqlNotificationRepository(SqlRepository, NotificationRepository):
    async def get(self, entity_id: NotificationId) -> Notification:
        async with self._transaction() as connection:
            result = await connection.execute(
                sa.select(_notifications).where(_notifications.c.id == entity_id.value)
            )
            row = result.mappings().one_or_none()
        if row is None:
            raise EntityNotFound(entity_id)
        return _notification(row)

    async def save(self, entity: Notification) -> None:
        await self._upsert(_notifications, _row(entity), insert_only=_INSERT_ONLY, unique=_UNIQUE)

    async def add(self, notification: Notification) -> None:
        await self._upsert(_notifications, _row(notification), unique=_UNIQUE)
