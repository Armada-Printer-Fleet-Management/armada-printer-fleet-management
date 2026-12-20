"""Fakes of the plugin ports for tests: an in-memory FileStore, keeping the port's promise that a
failed write stores nothing, a TokenVerifier that answers as it is told, an in-memory
IdentityDirectory, an EmailSender that keeps what it is sent, and a DeliveryReports mailbox."""

from collections.abc import AsyncIterable, AsyncIterator
from dataclasses import replace
from types import TracebackType
from typing import Self
from uuid import uuid4

from plugin_api.email import (
    DeliveryReport,
    DeliveryReportsError,
    EmailSendError,
    OutgoingEmail,
    ReceivedReport,
)
from plugin_api.file_store import FileStoreError, StoredFileNotFoundError
from plugin_api.identity_directory import (
    AccountDetails,
    AccountExistsError,
    IdentityDirectoryError,
    NewAccount,
)
from plugin_api.token_verifier import VerifiedToken


class MemoryFileStore:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.healthy = True

    def _fail_if_unhealthy(self) -> None:
        if not self.healthy:
            raise FileStoreError("localhost:3900 refused the connection")

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    async def read(self, key: str) -> AsyncIterator[bytes]:
        self._fail_if_unhealthy()
        if key not in self.objects:
            raise StoredFileNotFoundError(key)
        data = self.objects[key]

        async def chunks() -> AsyncIterator[bytes]:
            for start in range(0, len(data), 4):
                yield data[start : start + 4]

        return chunks()

    async def write(self, key: str, chunks: AsyncIterable[bytes]) -> None:
        self._fail_if_unhealthy()
        self.objects[key] = b"".join([chunk async for chunk in chunks])

    async def exists(self, key: str) -> bool:
        self._fail_if_unhealthy()
        return key in self.objects

    async def delete(self, key: str) -> None:
        self._fail_if_unhealthy()
        self.objects.pop(key, None)

    async def health_check(self) -> None:
        self._fail_if_unhealthy()


class FakeTokenVerifier:
    """Verifies every token as `verified`, or raises `error` from every call when it is set."""

    def __init__(self, verified: VerifiedToken, error: Exception | None = None) -> None:
        self.verified = verified
        self.error = error

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    async def verify(self, token: str) -> VerifiedToken:
        if self.error is not None:
            raise self.error
        return self.verified

    async def health_check(self) -> None:
        if self.error is not None:
            raise self.error


class MemoryIdentityDirectory:
    """Accounts held in memory, keeping the port's promises: a duplicate email is refused, and a
    failed call leaves nothing behind. Set `healthy` to False to make every call fail."""

    def __init__(self) -> None:
        self.accounts: dict[str, NewAccount] = {}
        self.disabled: set[str] = set()
        # The accounts whose sessions were ended by a role change.
        self.sessions_ended: set[str] = set()
        self.healthy = True

    def _fail_if_unhealthy(self) -> None:
        if not self.healthy:
            raise IdentityDirectoryError("localhost:8080 refused the connection")

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    async def create_account(self, account: NewAccount) -> str:
        self._fail_if_unhealthy()
        if any(existing.email == account.email for existing in self.accounts.values()):
            raise AccountExistsError("An account with this email already exists")
        subject = str(uuid4())
        self.accounts[subject] = account
        return subject

    async def delete_account(self, subject: str) -> None:
        self._fail_if_unhealthy()
        self.accounts.pop(subject, None)
        self.disabled.discard(subject)

    async def enable_account(self, subject: str) -> None:
        self._fail_if_unhealthy()
        if subject not in self.accounts:
            raise IdentityDirectoryError("No account has this subject")
        self.disabled.discard(subject)

    async def disable_account(self, subject: str) -> None:
        self._fail_if_unhealthy()
        if subject in self.accounts:
            self.disabled.add(subject)

    async def update_account(self, subject: str, details: AccountDetails) -> None:
        self._fail_if_unhealthy()
        account = self.accounts.get(subject)
        if account is None:
            raise IdentityDirectoryError("No account has this subject")
        self.accounts[subject] = replace(
            account, first_name=details.first_name, last_name=details.last_name
        )

    async def set_account_role(self, subject: str, role: str, previous_role: str) -> None:
        self._fail_if_unhealthy()
        account = self.accounts.get(subject)
        if account is None:
            raise IdentityDirectoryError("No account has this subject")
        # Each account holds one application role, so the swap replaces it whatever it was.
        self.accounts[subject] = replace(account, role=role)
        self.sessions_ended.add(subject)

    async def health_check(self) -> None:
        self._fail_if_unhealthy()


class MemoryEmailSender:
    """Keeps every email it accepts. While `refusing`, it refuses each one as the mail server
    would."""

    def __init__(self) -> None:
        self.sent: list[OutgoingEmail] = []
        self.refusing = False
        self.healthy = True

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        return None

    async def health_check(self) -> None:
        if not self.healthy:
            raise EmailSendError("localhost:465 refused the connection")

    async def send(self, email: OutgoingEmail) -> None:
        if self.refusing:
            raise EmailSendError("535 5.7.8 Authentication credentials invalid")
        self.sent.append(email)


class MemoryDeliveryReports:
    """A reports mailbox holding what tests put in it, oldest first."""

    def __init__(self) -> None:
        self.messages: dict[str, ReceivedReport] = {}
        self.healthy = True

    def deliver(self, report: DeliveryReport) -> None:
        key = str(uuid4())
        self.messages[key] = ReceivedReport(key, report, None)

    def deliver_rejected(self, reason: str) -> None:
        key = str(uuid4())
        self.messages[key] = ReceivedReport(key, None, reason)

    async def pending(self) -> list[ReceivedReport]:
        if not self.healthy:
            raise DeliveryReportsError("permission denied: /var/mail/reports")
        return list(self.messages.values())

    async def remove(self, key: str) -> None:
        self.messages.pop(key, None)
