from dataclasses import dataclass
from enum import Enum, auto
from types import TracebackType
from typing import Protocol, Self


@dataclass(frozen=True)
class OutgoingEmail:
    """One plain-text email to one recipient. The envelope ID comes back in every delivery report
    about it, so a report can be matched to the email that caused it."""

    envelope_id: str
    to: str
    subject: str
    body: str


class EmailSender(Protocol):
    """
    Hands emails to a mail server for delivery.

    A sender is opened with `async with` before use and closed when that block exits.
    """

    async def __aenter__(self) -> Self: ...

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None: ...

    async def send(self, email: OutgoingEmail) -> None:
        """
        Submit the email, asking for a delivery report on success, delay and failure.

        Returns once the mail server has accepted it, which only means it is queued: whether it
        is delivered comes later, as a delivery report.

        Raises EmailSendError if the email was not accepted, including when the connection
        cannot be secured or its certificate is not trusted. Nothing is ever sent unencrypted.
        """
        ...

    async def health_check(self) -> None:
        """
        Check that the mail server can be reached, secured and logged in to, sending nothing.

        Raises EmailSendError if it cannot.
        """
        ...


class EmailSendError(Exception):
    """Raised when the mail server did not accept an email, or failed a health check. Its
    message never contains the recipient's address, so it is safe to log."""


class DeliveryOutcome(Enum):
    """What a delivery report says happened. Delivered means the recipient's mail server
    accepted the email."""

    DELIVERED = auto()
    DELAYED = auto()
    FAILED = auto()


@dataclass(frozen=True)
class DeliveryReport:
    """A genuine delivery report about one email."""

    envelope_id: str
    outcome: DeliveryOutcome


@dataclass(frozen=True)
class ReceivedReport:
    """A message waiting in the reports mailbox. Exactly one of `report` and `rejected` is set:
    the report it holds, or why it is not a genuine delivery report."""

    key: str
    report: DeliveryReport | None
    rejected: str | None


class DeliveryReports(Protocol):
    """The mailbox the mail server's delivery reports arrive in."""

    async def pending(self) -> list[ReceivedReport]:
        """
        Every message waiting in the mailbox, oldest first, each parsed.

        Raises DeliveryReportsError if the mailbox cannot be read.
        """
        ...

    async def remove(self, key: str) -> None:
        """
        Remove a message once it has been dealt with. Nothing is done if it is already gone.

        Raises DeliveryReportsError if it cannot be removed.
        """
        ...


class DeliveryReportsError(Exception):
    """Raised when the reports mailbox cannot be read or changed."""
