import asyncio
from email import message_from_bytes
from pathlib import Path

import pytest
from conftest import PASSWORD, USERNAME, Certificates, FakeSmtpServer
from plugin_api.email import EmailSendError, OutgoingEmail

from email_smtp import SmtpEmailSender

EMAIL = OutgoingEmail(
    envelope_id="6f1c2c7e-58a0-4d3e-9a51-0d7c1f6a4b11",
    to="student@example.com",
    subject="Your print is ready",
    body="Collect it from the lab.",
)


def sender(port: int, ca_file: Path, password: str = PASSWORD) -> SmtpEmailSender:
    return SmtpEmailSender(
        host="127.0.0.1",
        port=port,
        username=USERNAME,
        password=password,
        from_address="noreply@sender.example.com",
        reports_address="delivery-reports@sender.example.com",
        ca_file=str(ca_file),
        timeout_seconds=5,
    )


def send(port: int, ca_file: Path, password: str = PASSWORD) -> None:
    asyncio.run(sender(port, ca_file, password).send(EMAIL))


# Sends with DSN


def test_a_server_offering_dsn_gets_the_email_with_report_requests(
    smtp_server: FakeSmtpServer, certificates: Certificates
) -> None:
    send(smtp_server.port, certificates.ca)

    [received] = smtp_server.received
    assert received.sender == "delivery-reports@sender.example.com"
    assert received.sender_params == ["RET=HDRS", f"ENVID={EMAIL.envelope_id}"]
    assert received.recipient == EMAIL.to
    assert received.recipient_params == ["NOTIFY=SUCCESS,FAILURE,DELAY"]
    message = message_from_bytes(received.data)
    assert (message["From"], message["To"], message["Subject"]) == (
        "noreply@sender.example.com",
        EMAIL.to,
        EMAIL.subject,
    )
    assert EMAIL.body.encode() in received.data


# No DSN when not offered


def test_a_server_without_dsn_gets_the_email_without_report_requests(
    certificates: Certificates,
) -> None:
    with FakeSmtpServer(certificates, dsn=False) as server:
        send(server.port, certificates.ca)

    [received] = server.received
    assert (received.sender_params, received.recipient_params) == ([], [])
    assert message_from_bytes(received.data)["Subject"] == EMAIL.subject


# Bad login refused


def test_a_refused_login_is_a_send_error(
    smtp_server: FakeSmtpServer, certificates: Certificates
) -> None:
    with pytest.raises(EmailSendError):
        send(smtp_server.port, certificates.ca, password="wrong-password")

    assert smtp_server.received == []


# Untrusted or plaintext


def test_a_certificate_from_another_ca_is_a_send_error(
    smtp_server: FakeSmtpServer, certificates: Certificates
) -> None:
    with pytest.raises(EmailSendError):
        send(smtp_server.port, certificates.other_ca)

    assert smtp_server.received == []


def test_a_server_that_does_not_speak_tls_is_a_send_error(certificates: Certificates) -> None:
    with FakeSmtpServer(certificates, tls=False) as server:
        with pytest.raises(EmailSendError):
            send(server.port, certificates.ca)

    assert server.received == []


# Address kept out of errors


def refused_error(certificates: Certificates, echoed_as: str) -> str:
    with FakeSmtpServer(certificates, refuse_recipient_as=echoed_as) as server:
        with pytest.raises(EmailSendError) as raised:
            send(server.port, certificates.ca)
    return str(raised.value)


def test_a_refused_recipient_is_kept_out_of_the_error(certificates: Certificates) -> None:
    assert EMAIL.to not in refused_error(certificates, echoed_as=EMAIL.to)


def test_the_recipient_is_kept_out_whatever_its_casing(certificates: Certificates) -> None:
    error = refused_error(certificates, echoed_as="Student@Example.COM")

    assert EMAIL.to not in error.lower()


def test_the_error_keeps_the_servers_code_and_reason(certificates: Certificates) -> None:
    error = refused_error(certificates, echoed_as=EMAIL.to)

    assert "550" in error
    assert "Recipient address rejected" in error


# Health check


def test_a_healthy_server_passes_the_check_and_is_sent_nothing(
    smtp_server: FakeSmtpServer, certificates: Certificates
) -> None:
    asyncio.run(sender(smtp_server.port, certificates.ca).health_check())

    assert smtp_server.received == []


@pytest.mark.parametrize(
    ("password", "trusted"),
    [("wrong-password", True), (PASSWORD, False)],
    ids=["refused login", "certificate from another CA"],
)
def test_a_server_that_cannot_be_logged_in_to_fails_the_check(
    smtp_server: FakeSmtpServer, certificates: Certificates, password: str, trusted: bool
) -> None:
    ca = certificates.ca if trusted else certificates.other_ca

    with pytest.raises(EmailSendError):
        asyncio.run(sender(smtp_server.port, ca, password).health_check())
