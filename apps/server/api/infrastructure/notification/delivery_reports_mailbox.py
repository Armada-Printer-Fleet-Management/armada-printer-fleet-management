from collections.abc import Callable

from core_domain.ddd import Unavailable
from core_domain.ids import NotificationId
from core_domain.notification import DeliveryOutcome
from plugin_api.email import DeliveryOutcome as PluginOutcome
from plugin_api.email import DeliveryReports, DeliveryReportsError, ReceivedReport

from api.domains.notification.email import ReceivedDeliveryReport

_DEPENDENCY = "delivery reports mailbox"
_OUTCOMES = {
    PluginOutcome.DELIVERED: DeliveryOutcome.DELIVERED,
    PluginOutcome.DELAYED: DeliveryOutcome.DELAYED,
    PluginOutcome.FAILED: DeliveryOutcome.FAILED,
}


def _received(message: ReceivedReport) -> ReceivedDeliveryReport:
    report = message.report
    if report is None:
        return ReceivedDeliveryReport(message.key, None, None, message.rejected)
    try:
        notification_id = NotificationId.parse(report.envelope_id)
    except ValueError:
        # Every email the server sends carries its notification's ID as the envelope ID.
        return ReceivedDeliveryReport(
            message.key, None, None, "names an envelope ID the server never sent"
        )
    return ReceivedDeliveryReport(message.key, notification_id, _OUTCOMES[report.outcome], None)


class DeliveryReportsMailbox:
    """The notification domain's delivery reports, read through the deployment's DeliveryReports
    plugin, with envelope IDs as typed notification IDs."""

    def __init__(self, build_reports: Callable[[], DeliveryReports]) -> None:
        self._build_reports = build_reports
        self._reports: DeliveryReports | None = None

    def _mailbox(self) -> DeliveryReports:
        if self._reports is None:
            self._reports = self._build_reports()
        return self._reports

    async def pending(self) -> list[ReceivedDeliveryReport]:
        try:
            messages = await self._mailbox().pending()
        except DeliveryReportsError as error:
            raise Unavailable(_DEPENDENCY) from error
        return [_received(message) for message in messages]

    async def remove(self, key: str) -> None:
        try:
            await self._mailbox().remove(key)
        except DeliveryReportsError as error:
            raise Unavailable(_DEPENDENCY) from error
