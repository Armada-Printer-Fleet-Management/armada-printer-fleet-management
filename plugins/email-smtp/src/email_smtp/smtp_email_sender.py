import asyncio
import re
import smtplib
import ssl
from collections.abc import Generator
from contextlib import contextmanager
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from types import TracebackType
from typing import Self

from plugin_api.email import EmailSendError, OutgoingEmail

# Delivery status notifications (RFC 3461): a report on success, delay and failure, returning only
# the headers so a bounce never carries the email's body back.
_DSN_RECIPIENT_OPTIONS = ["NOTIFY=SUCCESS,FAILURE,DELAY"]


class SmtpEmailSender:
    """Submits each email over a new SMTP connection that is encrypted from its first byte
    (implicit TLS), after logging in. The server's certificate must chain to `ca_file` when one is
    given, or to the system's trusted roots otherwise, and match `host`.

    The envelope sender is `reports_address`, so delivery reports come back there, while the From
    header is `from_address`."""

    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        from_address: str,
        reports_address: str,
        ca_file: str | None = None,
        timeout_seconds: float = 30,
    ) -> None:
        self._host = host
        self._port = port
        self._username = username
        self._password = password
        self._from_address = from_address
        self._reports_address = reports_address
        self._timeout = timeout_seconds
        # Verifies the certificate and its hostname. Given a CA file, only that CA is trusted.
        self._context = ssl.create_default_context(cafile=ca_file)
        self._context.minimum_version = ssl.TLSVersion.TLSv1_2

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    async def send(self, email: OutgoingEmail) -> None:
        await asyncio.to_thread(self._send, email)

    async def health_check(self) -> None:
        await asyncio.to_thread(self._health_check)

    def _message(self, email: OutgoingEmail) -> EmailMessage:
        message = EmailMessage()
        message["From"] = self._from_address
        message["To"] = email.to
        message["Subject"] = email.subject
        message["Date"] = formatdate(usegmt=True)
        message["Message-ID"] = make_msgid(domain=self._from_address.rpartition("@")[2] or None)
        message.set_content(email.body)
        return message

    @contextmanager
    def _logged_in(self) -> Generator[smtplib.SMTP_SSL]:
        with smtplib.SMTP_SSL(
            self._host, self._port, context=self._context, timeout=self._timeout
        ) as smtp:
            smtp.login(self._username, self._password)
            yield smtp

    def _health_check(self) -> None:
        try:
            with self._logged_in():
                pass
        except (smtplib.SMTPException, ssl.SSLError, OSError) as error:
            raise EmailSendError(f"The mail server failed its health check: {error}") from error

    def _send(self, email: OutgoingEmail) -> None:
        try:
            message = self._message(email).as_bytes()
            with self._logged_in() as smtp:
                # A server that does not offer DSN may refuse its parameters, so they are asked
                # for only where they are offered. The email is then sent without reports.
                dsn = smtp.has_extn("dsn")
                smtp.sendmail(
                    self._reports_address,
                    [email.to],
                    message,
                    mail_options=["RET=HDRS", f"ENVID={email.envelope_id}"] if dsn else [],
                    rcpt_options=_DSN_RECIPIENT_OPTIONS if dsn else [],
                )
        except (smtplib.SMTPException, ssl.SSLError, OSError, ValueError) as error:
            # Mail servers echo the recipient in their replies; it is personal data, kept out of
            # the error so the error can be logged.
            reason = re.sub(re.escape(email.to), "<recipient>", str(error), flags=re.IGNORECASE)
            raise EmailSendError(f"The mail server did not accept the email: {reason}") from error
