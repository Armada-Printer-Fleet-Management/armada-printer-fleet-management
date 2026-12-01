"""A mail client for the mail test suite: submits one message over implicit TLS and prints how
the server answered, as one word, so run.sh can assert on it. It uses smtplib because it can ask
for delivery status notifications (NOTIFY, ENVID), which curl cannot.

    python client.py send --host postfix --user server --password ... --mail-from ... --to ...
                          [--envid ID] [--notify SUCCESS,FAILURE,DELAY] [--no-login]
    python client.py plaintext --host postfix --port 465

Prints one of: accepted, auth-failed, rejected-<SMTP code>, refused, greeted, no-greeting.
"""

from __future__ import annotations

import argparse
import smtplib
import socket
import ssl
from email.message import EmailMessage


def send(args: argparse.Namespace) -> str:
    context = ssl.create_default_context(cafile=args.cafile)
    message = EmailMessage()
    message["From"] = args.header_from or args.mail_from
    message["To"] = args.to
    message["Subject"] = args.subject
    message.set_content("A message from Armada's mail test suite.\n")
    mail_options: list[str] = []
    rcpt_options: list[str] = []
    if args.envid:
        mail_options.append(f"ENVID={args.envid}")
    if args.notify:
        rcpt_options.append(f"NOTIFY={args.notify}")
    try:
        with smtplib.SMTP_SSL(
            args.host, args.port, context=context, timeout=30
        ) as smtp:
            if not args.no_login:
                smtp.login(args.user, args.password)
            smtp.send_message(
                message,
                from_addr=args.mail_from,
                to_addrs=[args.to],
                mail_options=mail_options,
                rcpt_options=rcpt_options,
            )
    except smtplib.SMTPAuthenticationError:
        return "auth-failed"
    except smtplib.SMTPSenderRefused as error:
        return f"rejected-{error.smtp_code}"
    except smtplib.SMTPRecipientsRefused as error:
        # Postfix applies its sender and client checks at RCPT time, so those refusals land here.
        return f"rejected-{min(code for code, _ in error.recipients.values())}"
    except smtplib.SMTPException:
        return "refused"
    return "accepted"


def plaintext(args: argparse.Namespace) -> str:
    """Connects without TLS and reports whether the server greets: a TLS-only port must not."""
    with socket.create_connection((args.host, args.port), timeout=10) as sock:
        sock.settimeout(5)
        try:
            greeting = sock.recv(64)
        except (TimeoutError, ConnectionResetError):
            return "no-greeting"
    return "greeted" if greeting.startswith(b"220") else "no-greeting"


def main() -> None:
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    sender = commands.add_parser("send")
    sender.add_argument("--host", default="postfix")
    sender.add_argument("--port", type=int, default=465)
    sender.add_argument("--cafile", default="/clients/ca.crt")
    sender.add_argument("--user", default="server")
    sender.add_argument("--password", default="")
    sender.add_argument("--no-login", action="store_true")
    sender.add_argument("--mail-from", required=True)
    sender.add_argument("--header-from")
    sender.add_argument("--to", required=True)
    sender.add_argument("--subject", default="mail test")
    sender.add_argument("--envid")
    sender.add_argument("--notify")
    plain = commands.add_parser("plaintext")
    plain.add_argument("--host", default="postfix")
    plain.add_argument("--port", type=int, default=465)
    args = parser.parse_args()
    print(send(args) if args.command == "send" else plaintext(args))


if __name__ == "__main__":
    main()
