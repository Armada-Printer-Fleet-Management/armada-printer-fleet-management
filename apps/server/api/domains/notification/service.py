from collections.abc import Callable
from datetime import datetime

from core_domain.ddd import EntityNotFound, RuleViolation, Service, Unavailable, change_async
from core_domain.ids import NotificationId, PrintJobId, UserId
from core_domain.notification import DeliveryOutcome, Notification, NotificationType

from api.domains.notification.email import DeliveryReports, Emails, HandledReport
from api.domains.notification.repository import NotificationRepository


class NotificationService(Service[NotificationRepository]):
    def __init__(
        self,
        repository: NotificationRepository,
        emails: Emails,
        reports: DeliveryReports,
        clock: Callable[[], datetime],
    ) -> None:
        super().__init__(repository)
        self._emails = emails
        self._reports = reports
        self._clock = clock

    async def notification(self, notification_id: NotificationId) -> Notification:
        return await self._repository.get(notification_id)

    async def send_email(
        self,
        user_id: UserId,
        address: str,
        type: NotificationType,
        subject: str,
        body: str,
        dedupe_key: str,
        print_job_id: PrintJobId | None = None,
    ) -> Notification:
        """Emails a user and returns the notification: SUBMITTED once the mail server queued it,
        FAILED if it did not accept it. The notification is stored before the email is sent, so
        every delivery report about it finds it. Raises AlreadyExists if the dedupe key was used
        before, and sends nothing."""
        notification = Notification.create_email(
            user_id, type, subject, body, dedupe_key, self._clock(), print_job_id
        )
        await self._repository.add(notification)
        try:
            await self._emails.send(notification.id, address, subject, body)
        except Unavailable:
            return await change_async(
                self._repository, notification.id, lambda n: n.mark_refused(self._clock())
            )
        return await change_async(
            self._repository, notification.id, lambda n: n.mark_submitted(self._clock())
        )

    async def record_delivery_reports(self) -> list[HandledReport]:
        """Records every waiting delivery report against its notification, then removes it. A
        message that is not a genuine report, names no notification, or contradicts what is
        already recorded changes nothing and is removed too. A report is removed only after its
        outcome is saved, and recording it twice changes nothing, so stopping part way through
        loses nothing."""
        handled: list[HandledReport] = []
        for received in await self._reports.pending():
            handled.append(
                await self._record(received.notification_id, received.outcome, received.rejected)
            )
            await self._reports.remove(received.key)
        return handled

    async def _record(
        self,
        notification_id: NotificationId | None,
        outcome: DeliveryOutcome | None,
        rejected: str | None,
    ) -> HandledReport:
        if notification_id is None or outcome is None:
            return HandledReport(notification_id, outcome, rejected or "not a delivery report")
        now = self._clock()
        try:
            await change_async(
                self._repository, notification_id, lambda n: n.record_outcome(outcome, now)
            )
        except EntityNotFound:
            return HandledReport(notification_id, outcome, "names an unknown notification")
        except RuleViolation as violation:
            return HandledReport(notification_id, outcome, str(violation))
        return HandledReport(notification_id, outcome, None)
