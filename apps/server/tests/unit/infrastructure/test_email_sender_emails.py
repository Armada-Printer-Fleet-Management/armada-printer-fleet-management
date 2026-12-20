import pytest
from core_domain.ddd import Unavailable

from api.infrastructure.notification.email_sender_emails import EmailSenderEmails
from tests.fakes import MemoryEmailSender


async def test_a_mail_server_failing_its_check_is_unavailable() -> None:
    sender = MemoryEmailSender()
    sender.healthy = False

    async with EmailSenderEmails(lambda: sender) as emails:
        with pytest.raises(Unavailable):
            await emails.health_check()
