import asyncio
from datetime import timedelta

import structlog

from api.domains.notification.service import NotificationService

logger = structlog.stdlib.get_logger(__name__)


class DeliveryReportPoller:
    """Reads the mail server's delivery reports on an interval and records each one against the
    notification it is about."""

    def __init__(self, notifications: NotificationService, interval: timedelta) -> None:
        self._notifications = notifications
        self._interval = interval

    async def poll(self) -> None:
        for handled in await self._notifications.record_delivery_reports():
            if handled.discarded is None:
                logger.info(
                    "email delivery recorded",
                    notification_id=str(handled.notification_id)
                    if handled.notification_id
                    else None,
                    outcome=handled.outcome.name.lower() if handled.outcome else None,
                )
            else:
                logger.warning(
                    "delivery report discarded",
                    notification_id=str(handled.notification_id)
                    if handled.notification_id
                    else None,
                    reason=handled.discarded,
                )

    async def run(self) -> None:
        """Polls until cancelled. A failed poll is logged and retried on the next interval."""
        while True:
            try:
                await self.poll()
            # Any failure is caught, or one bad poll would end the task silently. Cancellation
            # is not an Exception, so shutdown still stops the loop.
            except Exception:
                logger.exception("delivery report poll failed")
            await asyncio.sleep(self._interval.total_seconds())
