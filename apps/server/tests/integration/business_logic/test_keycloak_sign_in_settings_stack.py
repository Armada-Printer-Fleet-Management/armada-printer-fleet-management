"""Keycloak realm migration 0001, self-service sign-in, on the integration stack's realm, which
the session migrates as a deployment's is."""

from typing import cast

from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.keycloak.realm import VERSIONS
from migrations.identity_provider.runner import load_migrations

SIGN_IN_SETTINGS: dict[str, object] = {
    "registrationAllowed": True,
    "verifyEmail": True,
    "registrationEmailAsUsername": True,
    "loginWithEmailAllowed": True,
    "duplicateEmailsAllowed": False,
    "resetPasswordAllowed": True,
    "bruteForceProtected": True,
    "passwordPolicy": "length(8) and upperCase(1) and lowerCase(1) and digits(1)",
}


async def realm(keycloak: KeycloakAdminClient) -> dict[str, object]:
    response = await keycloak.request("GET", "")
    response.raise_for_status()
    return cast(dict[str, object], response.json())


async def test_the_realm_has_the_sign_in_settings(
    realm_migrate_client: KeycloakAdminClient,
) -> None:
    settings = await realm(realm_migrate_client)

    assert {name: settings.get(name) for name in SIGN_IN_SETTINGS} == SIGN_IN_SETTINGS


async def test_applying_it_again_changes_nothing(realm_migrate_client: KeycloakAdminClient) -> None:
    (migration,) = [found for found in load_migrations(VERSIONS) if found.revision == "0001"]
    before = await realm(realm_migrate_client)

    await migration.upgrade(realm_migrate_client)

    assert await realm(realm_migrate_client) == before
