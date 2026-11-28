from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class KeycloakMigrateSettings(BaseSettings):
    """The client that migrates the realm. It is separate from the server's own service account,
    so the running server never holds the right to change realm settings."""

    model_config = SettingsConfigDict(env_prefix="IDENTITY_")

    base_url: str
    realm: str = "armada"
    realm_migrate_client_id: str = "armada-realm-migrate"
    realm_migrate_secret: SecretStr
