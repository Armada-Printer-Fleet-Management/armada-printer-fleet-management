"""Brings the database, then the identity provider's own configuration, up to this image's newest
migrations, for the deploy stack's migrate service: `python -m migrations.migrate`, run from
apps/server.

Each is migrated by its folder beside this file: database/<database> and
identity_provider/<provider>. Either one at a revision this image does not know was migrated by a
newer version, and is left as it is.
"""

from collections.abc import Callable, Mapping

from api.infrastructure.auth.identity_directory_settings import (
    KEYCLOAK_IDENTITY_BACKEND,
    IdentitySettings,
)
from migrations.database.postgres import migrate as postgres
from migrations.identity_provider.keycloak import realm as keycloak

# Each identity backend's migrations, by the IDENTITY_BACKEND that chooses it. A backend without
# an entry has nothing of its own to migrate.
IDENTITY_PROVIDER_MIGRATIONS: Mapping[str, Callable[[], None]] = {
    KEYCLOAK_IDENTITY_BACKEND: keycloak.main,
}


def main() -> None:
    postgres.main()
    migrate_identity_provider = IDENTITY_PROVIDER_MIGRATIONS.get(IdentitySettings().backend)
    if migrate_identity_provider is not None:
        migrate_identity_provider()


if __name__ == "__main__":
    main()
