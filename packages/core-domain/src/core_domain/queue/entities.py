from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum, auto
from uuid import UUID

from core_domain.ddd import Entity
from core_domain.ids import PrinterQueueId, UserId

# The queue every installation has, provided by the system rather than created by a person.
GENERAL_QUEUE_ID = PrinterQueueId(UUID("00000000-0000-4000-8000-000000000401"))


class PrinterQueueRole(Enum):
    """Mirrors queue.v1.PrinterQueueRole, without UNSPECIFIED, which is never valid."""

    MEMBER = auto()
    MANAGER = auto()


@dataclass(frozen=True)
class PrinterQueueMembership:
    """One person's place in a queue. It has no identity of its own: a person is in a queue at
    most once."""

    user_id: UserId
    role: PrinterQueueRole
    expires_at: datetime | None = None


@dataclass(eq=False)
class PrinterQueue(Entity[PrinterQueueId]):
    """A line of print jobs waiting for a printer. Shared by every app; only the remote server
    persists a change to one.

    memberships and join_code_hash never leave the server, so on a client they are always empty."""

    id: PrinterQueueId
    name: str
    # Free text, such as course or club, since the kinds differ between institutions.
    type: str
    is_active: bool
    requires_approval: bool
    created_at: datetime
    updated_at: datetime
    description: str = ""
    # The owner. None for a queue the system provides.
    user_id: UserId | None = None
    # None means no limit.
    max_jobs_per_user: int | None = None
    # Kept out of repr, so logging a queue cannot expose it.
    join_code_hash: str | None = field(default=None, repr=False)
    memberships: list[PrinterQueueMembership] = field(default_factory=list[PrinterQueueMembership])

    def can_accept_jobs(self) -> bool:
        return self.is_active
