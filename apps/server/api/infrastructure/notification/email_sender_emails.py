from collections.abc import Callable
from contextlib import AsyncExitStack
from types import TracebackType
from typing import Self

import structlog
from core_domain.ddd import Unavailable
from core_domain.ids import NotificationId
from plugin_api.email import EmailSender, EmailSendError, OutgoingEmail

logger = structlog.stdlib.get_logger(__name__)

_DEPENDENCY = "mail server"


class EmailSenderEmails:
    """The notification domain's email in the deployment's EmailSender plugin. With mail off, no
    plugin is built and every send is refused. Builds the plugin when opened, not when
    constructed, so importing the app reads no configuration."""

    def __init__(self, open_sender: Callable[[], EmailSender] | None) -> None:
        self._open_sender = open_sender
        self._exit_stack = AsyncExitStack()
        self._sender: EmailSender | None = None

    async def __aenter__(self) -> Self:
        if self._open_sender is not None:
            self._sender = await self._exit_stack.enter_async_context(self._open_sender())
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        self._sender = None
        await self._exit_stack.aclose()

    async def health_check(self) -> None:
        """Raises Unavailable if the mail server cannot be reached, secured and logged in to, or
        mail is not set up."""
        if self._sender is None:
            raise Unavailable(_DEPENDENCY)
        try:
            await self._sender.health_check()
        except EmailSendError as error:
            raise Unavailable(_DEPENDENCY) from error

    async def send(self, notification_id: NotificationId, to: str, subject: str, body: str) -> None:
        if self._sender is None:
            logger.warning(
                "email not sent: mail is not set up", notification_id=str(notification_id)
            )
            raise Unavailable(_DEPENDENCY)
        email = OutgoingEmail(str(notification_id), to, subject, body)
        try:
            await self._sender.send(email)
        except EmailSendError as error:
            # The address stays out of the log, and out of the error: it is personal data, and the
            # ID finds it.
            logger.warning(
                "email not accepted by the mail server",
                notification_id=str(notification_id),
                reason=str(error),
            )
            raise Unavailable(_DEPENDENCY) from error
