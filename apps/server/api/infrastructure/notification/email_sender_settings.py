from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

SMTP_EMAIL_BACKEND = "smtp"


class MailSettings(BaseSettings):
    """Whether this deployment sends email, through which plugin, and where delivery reports
    arrive. Mail is off while MAIL_FROM is empty, as it is until a deployment sets a mail domain.
    Each plugin reads its own settings."""

    model_config = SettingsConfigDict(env_prefix="MAIL_")

    backend: str = SMTP_EMAIL_BACKEND
    from_address: str = Field(default="", validation_alias="MAIL_FROM")
    # The Maildir the mail server writes delivery reports into. Unset, no reports are read.
    reports_dir: str = ""
    # Seconds between reads of the reports Maildir.
    reports_interval: float = Field(default=60, gt=0)

    def enabled(self) -> bool:
        return bool(self.from_address)

    def reads_reports(self) -> bool:
        return self.enabled() and bool(self.reports_dir)


class SmtpMailSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="MAIL_")

    host: str
    port: int = 465
    username: str
    password: SecretStr
    reports_address: str
    # The CA the mail server's certificate must chain to. Unset, the system's roots are trusted.
    ca_file: str = ""
