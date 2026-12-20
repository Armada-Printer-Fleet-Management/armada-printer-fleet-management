import asyncio
import mailbox
from pathlib import Path

import pytest
from plugin_api.email import DeliveryOutcome, DeliveryReport, DeliveryReportsError

from email_smtp import MaildirDeliveryReports
from email_smtp.maildir_delivery_reports import parse_report

ENVELOPE_ID = "6f1c2c7e-58a0-4d3e-9a51-0d7c1f6a4b11"


def dsn(
    *,
    action: str = "relayed",
    return_path: str | None = "<>",
    envelope_id: str = ENVELOPE_ID,
    report_type: str = "delivery-status",
) -> bytes:
    """A delivery report shaped like the ones the deploy stack's Postfix writes."""
    return_path_line = f"Return-Path: {return_path}\n" if return_path is not None else ""
    envelope_line = f"Original-Envelope-Id: {envelope_id}\n" if envelope_id else ""
    text = f"""{return_path_line}Delivered-To: delivery-reports@sender.example.com
From: MAILER-DAEMON@sender.example.com (Mail Delivery System)
Subject: Successful Mail Delivery Report
To: delivery-reports@sender.example.com
MIME-Version: 1.0
Content-Type: multipart/report; report-type={report_type}; boundary="REPORT"

--REPORT
Content-Description: Notification
Content-Type: text/plain; charset=us-ascii

This is the mail system at host sender.example.com.

--REPORT
Content-Description: Delivery report
Content-Type: message/delivery-status

Reporting-MTA: dns; sender.example.com
X-Postfix-Queue-ID: 4F1A2B3C4D
{envelope_line}Arrival-Date: Thu,  1 Oct 2026 09:00:00 +0000 (UTC)

Final-Recipient: rfc822; student@example.com
Original-Recipient: rfc822;student@example.com
Action: {action}
Status: 2.0.0
Remote-MTA: dns; mx.example.com

--REPORT
Content-Description: Message Headers
Content-Type: text/rfc822-headers

From: noreply@sender.example.com
Subject: Your print is ready

--REPORT--
"""
    return text.replace("\n", "\r\n").encode()


# Outcomes parsed


@pytest.mark.parametrize(
    ("action", "outcome"),
    [
        ("relayed", DeliveryOutcome.DELIVERED),
        ("delivered", DeliveryOutcome.DELIVERED),
        ("delayed", DeliveryOutcome.DELAYED),
        ("failed", DeliveryOutcome.FAILED),
    ],
)
def test_a_report_gives_its_outcome_and_envelope_id(action: str, outcome: DeliveryOutcome) -> None:
    assert parse_report(dsn(action=action)) == DeliveryReport(ENVELOPE_ID, outcome)


# Rejections


@pytest.mark.parametrize(
    "raw",
    [
        pytest.param(
            b"Return-Path: <>\r\nSubject: hello\r\n\r\nNot a report.\r\n", id="plain email"
        ),
        pytest.param(dsn(report_type="disposition-notification"), id="other report type"),
        pytest.param(dsn(return_path="<someone@example.com>"), id="non-empty return path"),
        pytest.param(dsn(return_path=None), id="missing return path"),
        pytest.param(dsn(envelope_id=""), id="no envelope id"),
        pytest.param(dsn(action="unheard-of"), id="unknown action"),
    ],
)
def test_a_message_that_is_not_a_genuine_report_is_rejected_with_a_reason(raw: bytes) -> None:
    rejected = parse_report(raw)

    assert isinstance(rejected, str)
    assert rejected


# Maildir read and remove


def maildir(path: Path, *messages: bytes) -> MaildirDeliveryReports:
    box = mailbox.Maildir(path, create=True)
    for message in messages:
        box.add(message)
    return MaildirDeliveryReports(str(path))


def test_pending_lists_every_message_oldest_first_each_parsed(tmp_path: Path) -> None:
    reports = maildir(tmp_path / "reports", dsn(action="delayed"), b"Subject: junk\r\n\r\nx\r\n")

    pending = asyncio.run(reports.pending())

    assert [message.report for message in pending] == [
        DeliveryReport(ENVELOPE_ID, DeliveryOutcome.DELAYED),
        None,
    ]
    assert pending[0].rejected is None
    assert pending[1].rejected


def test_remove_deletes_a_message_and_removing_it_again_is_harmless(tmp_path: Path) -> None:
    reports = maildir(tmp_path / "reports", dsn(), dsn(action="failed"))
    first, second = asyncio.run(reports.pending())

    asyncio.run(reports.remove(first.key))
    asyncio.run(reports.remove(first.key))

    assert [message.key for message in asyncio.run(reports.pending())] == [second.key]


# Empty and missing Maildir


def test_a_mailbox_with_no_report_yet_has_none_pending(tmp_path: Path) -> None:
    # The mail server creates the directory, and its Maildir folders only with the first report.
    (tmp_path / "reports").mkdir()

    assert asyncio.run(MaildirDeliveryReports(str(tmp_path / "reports")).pending()) == []


def test_a_directory_holding_something_else_is_an_error(tmp_path: Path) -> None:
    (tmp_path / "notes.txt").write_text("not a mailbox")

    with pytest.raises(DeliveryReportsError):
        asyncio.run(MaildirDeliveryReports(str(tmp_path)).pending())


def test_a_missing_mailbox_is_an_error(tmp_path: Path) -> None:
    with pytest.raises(DeliveryReportsError):
        asyncio.run(MaildirDeliveryReports(str(tmp_path / "missing")).pending())
