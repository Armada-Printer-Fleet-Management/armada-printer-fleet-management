from collections import defaultdict
from collections.abc import Iterable
from uuid import UUID

import sqlalchemy as sa
from core_domain.ddd import EntityNotFound, Page
from core_domain.ids import PrinterQueueId, UserId
from core_domain.queue import PrinterQueue, PrinterQueueMembership
from sqlalchemy.ext.asyncio import AsyncConnection

from api.domains.queue.repository import PrinterQueueRepository
from api.infrastructure.enum_ids import PRINTER_QUEUE_ROLE_IDS, by_stored_id
from api.infrastructure.sql_columns import optional_typed_id, optional_uuid
from api.infrastructure.sql_repository import SqlRepository, UniqueFields

# The unique index on the lower-cased name.
_UNIQUE: UniqueFields = {"printer_queues_lower_name_key": ("printer queue", "name")}

_PRINTER_QUEUE_ROLE = by_stored_id(PRINTER_QUEUE_ROLE_IDS)

_metadata = sa.MetaData()
_printer_queues = sa.Table(
    "printer_queues",
    _metadata,
    sa.Column("id", sa.Uuid(), primary_key=True),
    sa.Column("name", sa.Text(), nullable=False),
    sa.Column("type", sa.Text(), nullable=False),
    sa.Column("description", sa.Text(), nullable=False),
    sa.Column("user_id", sa.Uuid(), nullable=True),
    sa.Column("is_active", sa.Boolean(), nullable=False),
    sa.Column("max_jobs_per_user", sa.Integer(), nullable=True),
    sa.Column("requires_approval", sa.Boolean(), nullable=False),
    sa.Column("join_code", sa.Text(), nullable=True),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
)
_memberships = sa.Table(
    "printer_queue_memberships",
    _metadata,
    sa.Column("printer_queue_id", sa.Uuid(), primary_key=True),
    sa.Column("user_id", sa.Uuid(), primary_key=True),
    sa.Column("role", sa.Uuid(), nullable=False),
    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
)


def _row(printer_queue: PrinterQueue) -> dict[str, object]:
    return {
        "id": printer_queue.id.value,
        "name": printer_queue.name,
        "type": printer_queue.type,
        "description": printer_queue.description,
        "user_id": optional_uuid(printer_queue.user_id),
        "is_active": printer_queue.is_active,
        "max_jobs_per_user": printer_queue.max_jobs_per_user,
        "requires_approval": printer_queue.requires_approval,
        "join_code": printer_queue.join_code,
        "created_at": printer_queue.created_at,
        "updated_at": printer_queue.updated_at,
    }


def _printer_queue(row: sa.RowMapping) -> PrinterQueue:
    """The queue without its memberships, which are in their own table."""
    return PrinterQueue(
        id=PrinterQueueId(row["id"]),
        name=row["name"],
        type=row["type"],
        description=row["description"],
        user_id=optional_typed_id(UserId, row["user_id"]),
        is_active=row["is_active"],
        max_jobs_per_user=row["max_jobs_per_user"],
        requires_approval=row["requires_approval"],
        join_code=row["join_code"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


async def _stored_memberships(
    connection: AsyncConnection, printer_queue_ids: Iterable[PrinterQueueId]
) -> dict[UUID, list[PrinterQueueMembership]]:
    """Each queue's memberships, longest-standing first."""
    result = await connection.execute(
        sa.select(_memberships)
        .where(_memberships.c.printer_queue_id.in_([each.value for each in printer_queue_ids]))
        .order_by(_memberships.c.created_at, _memberships.c.user_id)
    )
    memberships: defaultdict[UUID, list[PrinterQueueMembership]] = defaultdict(list)
    for row in result.mappings():
        memberships[row["printer_queue_id"]].append(
            PrinterQueueMembership(
                UserId(row["user_id"]), _PRINTER_QUEUE_ROLE[row["role"]], row["expires_at"]
            )
        )
    return memberships


class SqlPrinterQueueRepository(SqlRepository, PrinterQueueRepository):
    """Every queue is read with its memberships, since saving one read without them would remove
    everyone from it."""

    async def get(self, entity_id: PrinterQueueId) -> PrinterQueue:
        async with self._snapshot() as connection:
            result = await connection.execute(
                sa.select(_printer_queues).where(_printer_queues.c.id == entity_id.value)
            )
            row = result.mappings().one_or_none()
            if row is None:
                raise EntityNotFound(entity_id)
            memberships = await _stored_memberships(connection, [entity_id])
        printer_queue = _printer_queue(row)
        printer_queue.memberships = memberships.get(entity_id.value, [])
        return printer_queue

    async def save(self, entity: PrinterQueue) -> None:
        async with self._transaction() as connection:
            await self._upsert_on(connection, _printer_queues, _row(entity), unique=_UNIQUE)
            await self._save_memberships(connection, entity)

    async def _save_memberships(self, connection: AsyncConnection, entity: PrinterQueue) -> None:
        """Writes only the memberships that changed, so the others keep their timestamps."""
        in_queue = _memberships.c.printer_queue_id == entity.id.value
        memberships = await _stored_memberships(connection, [entity.id])
        stored = {each.user_id: each for each in memberships.get(entity.id.value, [])}
        wanted = {each.user_id: each for each in entity.memberships}

        removed = [user_id.value for user_id in stored if user_id not in wanted]
        if removed:
            await connection.execute(
                sa.delete(_memberships).where(in_queue, _memberships.c.user_id.in_(removed))
            )
        for user_id, membership in wanted.items():
            if stored.get(user_id) == membership:
                continue
            values: dict[str, object] = {
                "role": PRINTER_QUEUE_ROLE_IDS[membership.role],
                "expires_at": membership.expires_at,
                "updated_at": entity.updated_at,
            }
            if user_id in stored:
                await connection.execute(
                    sa.update(_memberships)
                    .where(in_queue, _memberships.c.user_id == user_id.value)
                    .values(values)
                )
            else:
                await connection.execute(
                    sa.insert(_memberships).values(
                        printer_queue_id=entity.id.value,
                        user_id=user_id.value,
                        created_at=entity.updated_at,
                        **values,
                    )
                )

    async def page(self, page_size: int, page_token: str) -> Page[PrinterQueue]:
        async with self._snapshot() as connection:
            page = await self._newest_first_page_on(
                connection, _printer_queues, _printer_queue, page_size, page_token
            )
            memberships = await _stored_memberships(connection, [each.id for each in page.items])
        for printer_queue in page.items:
            printer_queue.memberships = memberships.get(printer_queue.id.value, [])
        return page
