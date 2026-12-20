from dataclasses import dataclass
from typing import Protocol

from core_domain.ids import NotificationId
from core_domain.notification import DeliveryOutcome


class Emails(Protocol):
    """The mail server notifications are emailed through. Implementations are in
    api/infrastructure."""

    async def send(self, notification_id: NotificationId, to: str, subject: str, body: str) -> None:
        """Hands the email to the mail server, which queues it. Delivery reports about it carry
        the notification's ID. Raises Unavailable if the mail server did not accept it, or mail
        is not set up."""
        ...


@dataclass(frozen=True)
class ReceivedDeliveryReport:
    """A message in the reports mailbox. Either it names a notification and what happened to it,
    or `rejected` says why it is not a genuine delivery report."""

    key: str
    notification_id: NotificationId | None
    outcome: DeliveryOutcome | None
    rejected: str | None


@dataclass(frozen=True)
class HandledReport:
    """What became of one message from the reports mailbox. `discarded` says why it changed
    nothing; otherwise the outcome was recorded for the notification."""

    notification_id: NotificationId | None
    outcome: DeliveryOutcome | None
    discarded: str | None


class DeliveryReports(Protocol):
    """The mailbox the mail server's delivery reports arrive in."""

    async def pending(self) -> list[ReceivedDeliveryReport]:
        """Every waiting message, oldest first. Raises Unavailable if the mailbox cannot be
        read."""
        ...

    async def remove(self, key: str) -> None:
        """Removes a message once it has been dealt with. Raises Unavailable if it cannot."""
        ...
