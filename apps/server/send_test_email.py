"""Sends one test email to a user through the server's notification service, so a person can check
that the server's email reaches people. Reads the DB_* and MAIL_* environment variables.

    uv run --directory apps/server python send_test_email.py <user id> [--to <address>]

The email goes to the user's own address unless --to names another. The notification is stored
like any other, so its status follows the mail server's delivery reports.
"""

import argparse
import asyncio
import sys
from uuid import uuid4

from core_domain.ids import UserId
from core_domain.notification import Notification, NotificationStatus, NotificationType
from organization_info import read
from proto_utils.gen.organization.v1 import organization_info_pb2
from sqlalchemy.ext.asyncio import create_async_engine

from api.common.clock import clock
from api.common.settings import database_url
from api.domains.auth.service import UserService
from api.domains.notification.service import NotificationService
from api.infrastructure.auth.identity_directory_accounts import IdentityDirectoryAccounts
from api.infrastructure.auth.identity_directory_settings import IdentitySettings
from api.infrastructure.notification.delivery_reports_mailbox import DeliveryReportsMailbox
from api.infrastructure.notification.email_sender_emails import EmailSenderEmails
from api.infrastructure.notification.email_sender_settings import MailSettings
from api.infrastructure.notification_sql import SqlNotificationRepository
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.user_sql import SqlUserRepository
from api.plugins import build_delivery_reports, build_email_sender, build_identity_directory


async def send_test_email(user_id: UserId, to: str | None) -> Notification:
    mail = MailSettings()
    database = PostgresDatabase(lambda: create_async_engine(database_url()))
    emails = EmailSenderEmails((lambda: build_email_sender(mail)) if mail.enabled() else None)
    reports = DeliveryReportsMailbox(lambda: build_delivery_reports(mail))
    # Never opened: looking a user up reads only the database.
    accounts = IdentityDirectoryAccounts(lambda: build_identity_directory(IdentitySettings()))
    title = read(organization_info_pb2.OrganizationInfo()).title
    async with database, emails:
        user = await UserService(SqlUserRepository(database), accounts, clock).user(user_id)
        notifications = NotificationService(
            SqlNotificationRepository(database), emails, reports, clock
        )
        return await notifications.send_email(
            user.id,
            to or user.email,
            NotificationType.TEST,
            f"{title} test email",
            f"This is a test email from {title}. If you can read it, the server can send email.",
            # Each test is its own notification, never a repeat of an earlier one.
            f"test:{uuid4()}",
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Send a test email to a user.")
    parser.add_argument("user_id", type=UserId.parse, help="the user to email")
    parser.add_argument("--to", help="send to this address instead of the user's own")
    args = parser.parse_args()
    notification = asyncio.run(send_test_email(args.user_id, args.to))
    print(f"send test email: notification {notification.id} is {notification.status.name.lower()}")
    if notification.status is NotificationStatus.FAILED:
        print(
            "send test email: the mail server did not accept it; see the log above", file=sys.stderr
        )
        sys.exit(1)


if __name__ == "__main__":
    main()
