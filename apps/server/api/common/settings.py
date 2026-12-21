from urllib.parse import quote

from pydantic import PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class DatabaseSettings(BaseSettings):
    """Where the application database is. Read by the migrations and the dev seed."""

    model_config = SettingsConfigDict(env_prefix="DB_")

    host: str
    port: int = 5432
    name: str
    user: str
    password: SecretStr

    def url(self) -> str:
        # Quoted, because a generated password may hold characters a URL reserves.
        user = quote(self.user, safe="")
        password = quote(self.password.get_secret_value(), safe="")
        return f"postgresql+psycopg://{user}:{password}@{self.host}:{self.port}/{self.name}"


class DevDataSettings(BaseSettings):
    """Whether the stub printers start as the development data has them, some holding seeded jobs.
    Off unless DEV_DATA is set, so a deployment's printers never point at jobs it does not have.
    Needed while we still have in memory repositories."""

    dev_data: bool = False


class FileUploadSettings(BaseSettings):
    """Limits for raw file uploads."""

    model_config = SettingsConfigDict(env_prefix="FILE_UPLOAD_")

    max_size_bytes: PositiveInt = 500_000_000


def database_url() -> str:
    # Fields are filled from DB_* environment variables, which pyright cannot see.
    return DatabaseSettings().url()  # pyright: ignore[reportCallIssue]
