"""Keycloak's migrations: changes to the armada realm after its first import.

Keycloak imports infra/deploy/armada-realm.json only when the realm does not exist yet, so that
file is a frozen baseline and every later realm change is a migration in versions/. Each upgrade
is handed a KeycloakAdminClient signed in to the realm. The realm records the last one applied in
a realm attribute, beside the settings it describes.
"""

import asyncio
from http import HTTPStatus
from pathlib import Path
from typing import cast

from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.keycloak.settings import KeycloakMigrateSettings
from migrations.identity_provider.runner import BASELINE_REVISION, MigrationError, migrate

VERSIONS = Path(__file__).parent / "versions"
REVISION_ATTRIBUTE = "armadaRealmRevision"


async def _realm(keycloak: KeycloakAdminClient) -> dict[str, object]:
    response = await keycloak.request("GET", "")
    if response.status_code != HTTPStatus.OK:
        raise MigrationError(f"Keycloak refused to read the realm ({response.status_code})")
    body = cast(object, response.json())
    if not isinstance(body, dict):
        raise MigrationError("Keycloak returned a malformed realm")
    return cast(dict[str, object], body)


def _attributes(realm: dict[str, object]) -> dict[str, object]:
    attributes = realm.get("attributes")
    return cast(dict[str, object], attributes) if isinstance(attributes, dict) else {}


async def set_realm_attributes(keycloak: KeycloakAdminClient, changes: dict[str, str]) -> None:
    """Sets realm attributes and keeps the rest. A realm update that names attributes replaces
    all of them, the revision among them, so a migration changes attributes only through this."""
    attributes = _attributes(await _realm(keycloak)) | changes
    response = await keycloak.request("PUT", "", {"attributes": attributes})
    if response.status_code != HTTPStatus.NO_CONTENT:
        raise MigrationError(
            f"Keycloak refused to set realm attributes {sorted(changes)} ({response.status_code})"
        )


class KeycloakRealmRevisions:
    """Records the realm's revision in one of its own attributes."""

    description = "the Keycloak realm"

    def __init__(self, keycloak: KeycloakAdminClient) -> None:
        self._keycloak = keycloak

    async def revision(self) -> str | None:
        revision = _attributes(await _realm(self._keycloak)).get(REVISION_ATTRIBUTE)
        return revision if isinstance(revision, str) and revision else None

    async def record(self, revision: str) -> None:
        await set_realm_attributes(self._keycloak, {REVISION_ATTRIBUTE: revision})


async def current_revision(keycloak: KeycloakAdminClient) -> str:
    return await KeycloakRealmRevisions(keycloak).revision() or BASELINE_REVISION


async def migrate_realm(keycloak: KeycloakAdminClient, versions: Path = VERSIONS) -> list[str]:
    return await migrate(keycloak, KeycloakRealmRevisions(keycloak), versions)


async def migrate_from_settings(settings: KeycloakMigrateSettings) -> list[str]:
    async with KeycloakAdminClient(
        base_url=settings.base_url,
        realm=settings.realm,
        client_id=settings.realm_migrate_client_id,
        client_secret=settings.realm_migrate_secret.get_secret_value(),
    ) as keycloak:
        return await migrate_realm(keycloak)


def main() -> None:
    settings = KeycloakMigrateSettings()  # pyright: ignore[reportCallIssue]
    asyncio.run(migrate_from_settings(settings))
