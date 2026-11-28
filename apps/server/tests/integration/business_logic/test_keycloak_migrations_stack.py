"""Keycloak's realm migrations against the integration stack's real Keycloak, signed in as the
baseline realm's armada-realm-migrate client. Keycloak is not reset between tests, so each test
puts the realm's attributes back as it found them."""

from collections.abc import AsyncIterator
from pathlib import Path
from typing import cast

import pytest
from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.keycloak.realm import (
    REVISION_ATTRIBUTE,
    VERSIONS,
    current_revision,
    migrate_realm,
)
from migrations.identity_provider.runner import BASELINE_REVISION, load_migrations

PROBE_ATTRIBUTE = "armadaTestProbe"


async def realm_attributes(keycloak: KeycloakAdminClient) -> dict[str, str]:
    response = await keycloak.request("GET", "")
    response.raise_for_status()
    realm = cast(dict[str, object], response.json())
    return cast(dict[str, str], realm.get("attributes") or {})


async def replace_realm_attributes(
    keycloak: KeycloakAdminClient, attributes: dict[str, str]
) -> None:
    response = await keycloak.request("PUT", "", {"attributes": attributes})
    response.raise_for_status()


@pytest.fixture
async def keycloak(stack_environment: dict[str, str]) -> AsyncIterator[KeycloakAdminClient]:
    """The realm's admin API as the migrate client, with the realm set back to the baseline
    revision for the test and its attributes restored after it."""
    async with KeycloakAdminClient(
        base_url=stack_environment["IDENTITY_BASE_URL"],
        realm="armada",
        client_id="armada-realm-migrate",
        client_secret=stack_environment["IDENTITY_REALM_MIGRATE_SECRET"],
    ) as client:
        original = await realm_attributes(client)
        baseline = {name: value for name, value in original.items() if name != REVISION_ATTRIBUTE}
        await replace_realm_attributes(client, baseline)
        try:
            yield client
        finally:
            await replace_realm_attributes(client, original)


async def test_a_migration_is_applied_and_recorded_keeping_the_other_attributes(
    keycloak: KeycloakAdminClient, tmp_path: Path
) -> None:
    before = await realm_attributes(keycloak)
    (tmp_path / "0001_probe.py").write_text(
        "from migrations.identity_provider.keycloak.realm import set_realm_attributes\n\n"
        'revision = "0001"\n\n\n'
        "async def upgrade(keycloak):\n"
        f'    await set_realm_attributes(keycloak, {{"{PROBE_ATTRIBUTE}": "applied"}})\n',
        encoding="utf-8",
    )

    applied = await migrate_realm(keycloak, tmp_path)

    after = await realm_attributes(keycloak)
    assert applied == ["0001"]
    assert after[REVISION_ATTRIBUTE] == "0001"
    assert after[PROBE_ATTRIBUTE] == "applied"
    assert before.items() <= after.items()


async def test_the_baseline_realm_takes_this_versions_own_migrations(
    keycloak: KeycloakAdminClient,
) -> None:
    assert await current_revision(keycloak) == BASELINE_REVISION

    await migrate_realm(keycloak)

    newest = max(
        (migration.revision for migration in load_migrations(VERSIONS)),
        default=BASELINE_REVISION,
    )
    assert await current_revision(keycloak) == newest
