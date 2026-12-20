import asyncio
import mailbox
import os
from email import message_from_bytes, policy
from email.message import Message
from typing import cast

from plugin_api.email import (
    DeliveryOutcome,
    DeliveryReport,
    DeliveryReportsError,
    ReceivedReport,
)

# RFC 3464 actions. Relayed means handed on to a server that sends no reports of its own, which is
# what a mail server that ignores recipients' DSN support says on every success. Expanded is left
# out: it is not final, and a failure may still follow it.
_OUTCOMES = {
    "delivered": DeliveryOutcome.DELIVERED,
    "relayed": DeliveryOutcome.DELIVERED,
    "delayed": DeliveryOutcome.DELAYED,
    "failed": DeliveryOutcome.FAILED,
}


def parse_report(raw: bytes) -> DeliveryReport | str:
    """The delivery report a message holds, or why it is not a genuine one. A genuine report is a
    multipart/report of type delivery-status, from the mail server itself (an empty return path),
    naming the envelope ID of the email it is about."""
    message = message_from_bytes(raw, policy=policy.default)
    if (
        message.get_content_type() != "multipart/report"
        or message.get_param("report-type") != "delivery-status"
    ):
        return "not a delivery status report"
    if str(message.get("Return-Path", "")).strip() != "<>":
        return "not from the mail server itself: its return path is not empty"
    status = next(
        (part for part in message.walk() if part.get_content_type() == "message/delivery-status"),
        None,
    )
    if status is None:
        return "has no delivery status"
    # The email package parses a delivery status into one header block per message and recipient.
    blocks = cast(object, status.get_payload())
    if not isinstance(blocks, list):
        return "has a malformed delivery status"
    fields: list[Message[str, str]] = [
        cast("Message[str, str]", block)
        for block in cast(list[object], blocks)
        if isinstance(block, Message)
    ]
    if len(fields) < 2:
        return "has no recipient in its delivery status"
    per_message, recipient = fields[0], fields[1]
    envelope_id = str(per_message.get("Original-Envelope-Id", "")).strip()
    if not envelope_id:
        return "names no envelope ID"
    action = str(recipient.get("Action", "")).strip().lower()
    outcome = _OUTCOMES.get(action)
    if outcome is None:
        return f"has an unknown action {action!r}"
    return DeliveryReport(envelope_id, outcome)


class MaildirDeliveryReports:
    """The delivery reports a mail server writes into a Maildir. The mail server creates the
    Maildir; this never does, so a wrong path is an error rather than an empty mailbox."""

    def __init__(self, path: str) -> None:
        self._path = path

    def _mailbox(self) -> mailbox.Maildir:
        return mailbox.Maildir(self._path, factory=None, create=False)

    def _nothing_written_yet(self) -> bool:
        # The mail server creates the directory empty, and the Maildir's folders only with its
        # first report. A directory holding anything else is the wrong path, and an error.
        return os.path.isdir(self._path) and not os.listdir(self._path)

    async def pending(self) -> list[ReceivedReport]:
        return await asyncio.to_thread(self._pending)

    async def remove(self, key: str) -> None:
        await asyncio.to_thread(self._remove, key)

    def _pending(self) -> list[ReceivedReport]:
        received: list[ReceivedReport] = []
        if self._nothing_written_yet():
            return received
        try:
            box = self._mailbox()
            # Maildir names start with the delivery time, so sorting them puts the oldest first.
            for key in sorted(box.keys()):
                try:
                    raw = box.get_bytes(key)
                except KeyError:
                    continue  # Removed since it was listed.
                try:
                    parsed = parse_report(raw)
                except Exception as error:  # A malformed message must not stop the others.
                    parsed = f"cannot be parsed: {error}"
                if isinstance(parsed, DeliveryReport):
                    received.append(ReceivedReport(key, parsed, None))
                else:
                    received.append(ReceivedReport(key, None, parsed))
        except (OSError, mailbox.Error) as error:
            raise DeliveryReportsError(f"Cannot read the reports Maildir {self._path}") from error
        return received

    def _remove(self, key: str) -> None:
        if self._nothing_written_yet():
            return
        try:
            self._mailbox().discard(key)
        except (OSError, mailbox.Error) as error:
            raise DeliveryReportsError(f"Cannot remove report {key}") from error
