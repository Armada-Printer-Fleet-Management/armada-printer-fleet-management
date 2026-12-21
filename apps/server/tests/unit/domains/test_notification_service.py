from collections.abc import AsyncIterator

import pytest
from core_domain.ddd import AlreadyExists, Unavailable
from core_domain.ids import NotificationId
from core_domain.notification import Notification, NotificationStatus, NotificationType
from plugin_api.email import DeliveryOutcome as ReportedOutcome
from plugin_api.email import DeliveryReport

from api.domains.notification.service import NotificationService
from api.infrastructure.dev_data import STUB_STUDENT_ID
from api.infrastructure.notification.delivery_reports_mailbox import DeliveryReportsMailbox
from api.infrastructure.notification.email_sender_emails import EmailSenderEmails
from api.infrastructure.notification_memory import InMemoryNotificationRepository
from tests.fakes import MemoryDeliveryReports, MemoryEmailSender
from tests.samples import NOW

ADDRESS = "student@example.com"


class UnsavableNotifications(InMemoryNotificationRepository):
    """Stores new notifications, but the database is down for every change after that."""

    async def save(self, entity: Notification) -> None:
        raise Unavailable("database")


@pytest.fixture
def sender() -> MemoryEmailSender:
    return MemoryEmailSender()


@pytest.fixture
def mailbox() -> MemoryDeliveryReports:
    return MemoryDeliveryReports()


def build(
    repository: InMemoryNotificationRepository,
    emails: EmailSenderEmails,
    mailbox: MemoryDeliveryReports,
) -> NotificationService:
    return NotificationService(
        repository, emails, DeliveryReportsMailbox(lambda: mailbox), clock=lambda: NOW
    )


@pytest.fixture
async def service(
    sender: MemoryEmailSender, mailbox: MemoryDeliveryReports
) -> AsyncIterator[NotificationService]:
    async with EmailSenderEmails(lambda: sender) as emails:
        yield build(InMemoryNotificationRepository(), emails, mailbox)


async def send(service: NotificationService, dedupe_key: str = "job:1:ready") -> Notification:
    return await service.send_email(
        STUB_STUDENT_ID,
        ADDRESS,
        NotificationType.JOB_STATUS,
        "Your print is ready",
        "Collect it from the lab.",
        dedupe_key,
    )


# send_email paths


async def test_an_accepted_email_is_stored_as_submitted(
    service: NotificationService, sender: MemoryEmailSender
) -> None:
    notification = await send(service)

    assert notification.status is NotificationStatus.SUBMITTED
    assert notification.sent_at == NOW
    assert await service.notification(notification.id) == notification
    [email] = sender.sent
    assert (email.envelope_id, email.to, email.subject) == (
        str(notification.id.value),
        ADDRESS,
        "Your print is ready",
    )


async def test_a_refused_email_is_stored_as_failed(
    service: NotificationService, sender: MemoryEmailSender
) -> None:
    sender.refusing = True

    notification = await send(service)

    assert notification.status is NotificationStatus.FAILED
    assert (await service.notification(notification.id)).status is NotificationStatus.FAILED


async def test_a_repeated_dedupe_key_is_refused_and_sends_nothing(
    service: NotificationService, sender: MemoryEmailSender
) -> None:
    await send(service)

    with pytest.raises(AlreadyExists):
        await send(service)

    assert len(sender.sent) == 1


# Mail off


async def test_with_mail_off_an_email_is_stored_as_failed(mailbox: MemoryDeliveryReports) -> None:
    async with EmailSenderEmails(None) as emails:
        service = build(InMemoryNotificationRepository(), emails, mailbox)

        notification = await send(service)

    assert notification.status is NotificationStatus.FAILED


# Report handling


def report(notification_id: NotificationId, outcome: ReportedOutcome) -> DeliveryReport:
    return DeliveryReport(str(notification_id.value), outcome)


async def test_a_genuine_report_records_its_outcome_and_is_removed(
    service: NotificationService, mailbox: MemoryDeliveryReports
) -> None:
    notification = await send(service)
    mailbox.deliver(report(notification.id, ReportedOutcome.DELIVERED))

    [handled] = await service.record_delivery_reports()

    assert handled.discarded is None
    assert (await service.notification(notification.id)).status is NotificationStatus.DELIVERED
    assert mailbox.messages == {}


async def test_a_report_on_an_unknown_notification_is_discarded_and_removed(
    service: NotificationService, mailbox: MemoryDeliveryReports
) -> None:
    mailbox.deliver(report(NotificationId.new(), ReportedOutcome.FAILED))

    [handled] = await service.record_delivery_reports()

    assert handled.discarded == "names an unknown notification"
    assert mailbox.messages == {}


async def test_a_rejected_message_is_discarded_with_its_reason_and_removed(
    service: NotificationService, mailbox: MemoryDeliveryReports
) -> None:
    mailbox.deliver_rejected("not a delivery status report")

    [handled] = await service.record_delivery_reports()

    assert handled.discarded == "not a delivery status report"
    assert mailbox.messages == {}


async def test_a_report_contradicting_a_final_status_is_discarded_and_changes_nothing(
    service: NotificationService, mailbox: MemoryDeliveryReports
) -> None:
    notification = await send(service)
    mailbox.deliver(report(notification.id, ReportedOutcome.DELIVERED))
    mailbox.deliver(report(notification.id, ReportedOutcome.DELAYED))

    recorded, contradiction = await service.record_delivery_reports()

    assert recorded.discarded is None
    assert contradiction.discarded
    assert (await service.notification(notification.id)).status is NotificationStatus.DELIVERED
    assert mailbox.messages == {}


async def test_a_report_whose_outcome_cannot_be_saved_stays_in_the_mailbox(
    sender: MemoryEmailSender, mailbox: MemoryDeliveryReports
) -> None:
    repository = UnsavableNotifications()
    async with EmailSenderEmails(lambda: sender) as emails:
        service = build(repository, emails, mailbox)
        notification = Notification.create_email(
            STUB_STUDENT_ID, NotificationType.TEST, "Test", "Body", "test:1", NOW
        )
        await repository.add(notification)
        mailbox.deliver(report(notification.id, ReportedOutcome.DELIVERED))

        with pytest.raises(Unavailable):
            await service.record_delivery_reports()

    assert len(mailbox.messages) == 1
