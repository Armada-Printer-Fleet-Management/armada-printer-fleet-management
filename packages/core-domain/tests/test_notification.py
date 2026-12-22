from datetime import UTC, datetime, timedelta

import pytest

from core_domain.ddd import RuleViolation
from core_domain.ids import UserId
from core_domain.notification import (
    DeliveryOutcome,
    Notification,
    NotificationChannel,
    NotificationStatus,
    NotificationType,
)

NOW = datetime(2026, 10, 1, tzinfo=UTC)
LATER = NOW + timedelta(minutes=5)

STATUS_FOR = {
    DeliveryOutcome.DELAYED: NotificationStatus.DELAYED,
    DeliveryOutcome.DELIVERED: NotificationStatus.DELIVERED,
    DeliveryOutcome.FAILED: NotificationStatus.FAILED,
}


def create(
    *, subject: str = "Your print is ready", dedupe_key: str = "job:1:ready"
) -> Notification:
    return Notification.create_email(
        UserId.new(), NotificationType.JOB_STATUS, subject, "Collect it.", dedupe_key, NOW
    )


def in_status(status: NotificationStatus) -> Notification:
    notification = create()
    notification.status = status
    return notification


# Create and submit


def test_create_email_starts_pending_on_the_email_channel() -> None:
    notification = create()

    assert notification.status is NotificationStatus.PENDING
    assert notification.channel is NotificationChannel.EMAIL
    assert (notification.sent_at, notification.read_at) == (None, None)
    assert (notification.created_at, notification.updated_at) == (NOW, NOW)


def test_mark_submitted_records_when_it_was_sent() -> None:
    notification = create()

    notification.mark_submitted(LATER)

    assert notification.status is NotificationStatus.SUBMITTED
    assert (notification.sent_at, notification.updated_at) == (LATER, LATER)


def test_mark_refused_fails_it_without_a_sent_time() -> None:
    notification = create()

    notification.mark_refused(LATER)

    assert notification.status is NotificationStatus.FAILED
    assert (notification.sent_at, notification.updated_at) == (None, LATER)


@pytest.mark.parametrize(
    "status", [s for s in NotificationStatus if s is not NotificationStatus.PENDING]
)
def test_only_a_pending_notification_can_be_submitted_or_refused(
    status: NotificationStatus,
) -> None:
    notification = in_status(status)

    with pytest.raises(RuleViolation):
        notification.mark_submitted(LATER)
    with pytest.raises(RuleViolation):
        notification.mark_refused(LATER)

    assert (notification.status, notification.updated_at) == (status, NOW)


# Subject and dedupe rules


@pytest.mark.parametrize(
    "subject",
    ["", "   ", "Line one\nline two", "Line one\rline two"],
    ids=["empty", "blank", "lf", "cr"],
)
def test_create_email_refuses_a_subject_not_on_one_line(subject: str) -> None:
    with pytest.raises(RuleViolation):
        create(subject=subject)


def test_create_email_refuses_an_empty_dedupe_key() -> None:
    with pytest.raises(RuleViolation):
        create(dedupe_key="")


# Outcome transitions


@pytest.mark.parametrize("start", [NotificationStatus.PENDING, NotificationStatus.SUBMITTED])
@pytest.mark.parametrize("outcome", list(DeliveryOutcome))
def test_a_report_moves_an_email_on_from_pending_or_submitted(
    start: NotificationStatus, outcome: DeliveryOutcome
) -> None:
    notification = in_status(start)

    notification.record_outcome(outcome, LATER)

    assert (notification.status, notification.updated_at) == (STATUS_FOR[outcome], LATER)


@pytest.mark.parametrize("outcome", [DeliveryOutcome.DELIVERED, DeliveryOutcome.FAILED])
def test_a_delayed_email_can_still_be_delivered_or_fail(outcome: DeliveryOutcome) -> None:
    notification = in_status(NotificationStatus.DELAYED)

    notification.record_outcome(outcome, LATER)

    assert notification.status is STATUS_FOR[outcome]


@pytest.mark.parametrize("outcome", list(DeliveryOutcome))
def test_recording_the_outcome_it_already_has_changes_nothing(outcome: DeliveryOutcome) -> None:
    notification = in_status(STATUS_FOR[outcome])

    notification.record_outcome(outcome, LATER)

    assert (notification.status, notification.updated_at) == (STATUS_FOR[outcome], NOW)


# Final states hold


@pytest.mark.parametrize(
    ("final", "outcome"),
    [
        (final, outcome)
        for final in (NotificationStatus.DELIVERED, NotificationStatus.FAILED)
        for outcome in DeliveryOutcome
        if STATUS_FOR[outcome] is not final
    ],
)
def test_a_final_status_refuses_any_other_outcome(
    final: NotificationStatus, outcome: DeliveryOutcome
) -> None:
    notification = in_status(final)

    with pytest.raises(RuleViolation):
        notification.record_outcome(outcome, LATER)

    assert (notification.status, notification.updated_at) == (final, NOW)


@pytest.mark.parametrize("status", list(NotificationStatus))
@pytest.mark.parametrize("outcome", list(DeliveryOutcome))
def test_can_record_agrees_with_record_outcome(
    status: NotificationStatus, outcome: DeliveryOutcome
) -> None:
    notification = in_status(status)
    allowed = notification.can_record(outcome)

    try:
        notification.record_outcome(outcome, LATER)
        refused = False
    except RuleViolation:
        refused = True

    assert allowed is not refused
