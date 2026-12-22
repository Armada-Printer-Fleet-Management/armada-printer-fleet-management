from dataclasses import dataclass
from datetime import datetime
from enum import Enum, auto
from typing import Self

from core_domain.ddd import Entity, RuleViolation
from core_domain.ids import NotificationId, PrintJobId, UserId


class NotificationType(Enum):
    """What a notification is about."""

    JOB_STATUS = auto()
    LOW_BALANCE = auto()
    BROADCAST = auto()
    # Sent by hand to check that email reaches people.
    TEST = auto()


class NotificationChannel(Enum):
    EMAIL = auto()
    IN_APP = auto()


class NotificationStatus(Enum):
    """How far a notification got. An email is SUBMITTED once the mail server queues it; only the
    mail server's delivery report says whether it was DELAYED, DELIVERED or FAILED."""

    PENDING = auto()
    SUBMITTED = auto()
    DELAYED = auto()
    DELIVERED = auto()
    FAILED = auto()


class DeliveryOutcome(Enum):
    """What a delivery report says happened to an email. Delivered means the recipient's mail
    server accepted it, which is as far as any sender can see."""

    DELAYED = auto()
    DELIVERED = auto()
    FAILED = auto()


_FINAL = {NotificationStatus.DELIVERED, NotificationStatus.FAILED}
_STATUS_FOR: dict[DeliveryOutcome, NotificationStatus] = {
    DeliveryOutcome.DELAYED: NotificationStatus.DELAYED,
    DeliveryOutcome.DELIVERED: NotificationStatus.DELIVERED,
    DeliveryOutcome.FAILED: NotificationStatus.FAILED,
}


@dataclass(eq=False)
class Notification(Entity[NotificationId]):
    """One message to one user on one channel. Its dedupe_key is unique, so the same event never
    notifies twice."""

    id: NotificationId
    user_id: UserId
    type: NotificationType
    channel: NotificationChannel
    subject: str
    body: str
    print_job_id: PrintJobId | None
    dedupe_key: str
    status: NotificationStatus
    sent_at: datetime | None
    read_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def create_email(
        cls,
        user_id: UserId,
        type: NotificationType,
        subject: str,
        body: str,
        dedupe_key: str,
        now: datetime,
        print_job_id: PrintJobId | None = None,
    ) -> Self:
        """An email not yet handed to the mail server."""
        # A line break in a subject would start a new email header.
        if not subject.strip() or "\n" in subject or "\r" in subject:
            raise RuleViolation("An email needs a subject on one line")
        if not dedupe_key:
            raise RuleViolation("A notification needs a dedupe key")
        return cls(
            id=NotificationId.new(),
            user_id=user_id,
            type=type,
            channel=NotificationChannel.EMAIL,
            subject=subject,
            body=body,
            print_job_id=print_job_id,
            dedupe_key=dedupe_key,
            status=NotificationStatus.PENDING,
            sent_at=None,
            read_at=None,
            created_at=now,
            updated_at=now,
        )

    def mark_submitted(self, now: datetime) -> None:
        """The mail server accepted the email and queued it for delivery."""
        self._require_pending("submitted")
        self.status = NotificationStatus.SUBMITTED
        self.sent_at = now
        self.updated_at = now

    def mark_refused(self, now: datetime) -> None:
        """The mail server never accepted the email, so it will not be delivered."""
        self._require_pending("refused")
        self.status = NotificationStatus.FAILED
        self.updated_at = now

    def can_record(self, outcome: DeliveryOutcome) -> bool:
        """False when a delivery report contradicts a final status. A report already recorded
        can be recorded again, so a report read twice changes nothing."""
        if self.channel is not NotificationChannel.EMAIL:
            return False
        if self.status in _FINAL:
            return _STATUS_FOR[outcome] is self.status
        return True

    def record_outcome(self, outcome: DeliveryOutcome, now: datetime) -> None:
        """Applies a delivery report. A report for the status the email already has changes
        nothing, so reading the same report twice is harmless."""
        if not self.can_record(outcome):
            raise RuleViolation(
                f"A {self.status.name.lower()} notification cannot become "
                f"{_STATUS_FOR[outcome].name.lower()}"
            )
        status = _STATUS_FOR[outcome]
        if status is self.status:
            return
        self.status = status
        self.updated_at = now

    def _require_pending(self, action: str) -> None:
        if self.status is not NotificationStatus.PENDING:
            raise RuleViolation(
                f"Only a pending notification can be {action}, not a {self.status.name.lower()} one"
            )
