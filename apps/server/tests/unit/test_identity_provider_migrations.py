"""The identity provider migration runner, through Keycloak's realm revisions, against a fake
Keycloak realm served through httpx2.MockTransport. Migrations are fixture files written to a
temporary folder for each test."""

import json
from pathlib import Path
from typing import cast

import httpx2
import pytest
from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.keycloak.realm import (
    REVISION_ATTRIBUTE,
    migrate_realm,
    set_realm_attributes,
)
from migrations.identity_provider.runner import MigrationError, load_migrations

BASE_URL = "http://keycloak.test/auth"
REALM = "armada"
CLIENT_ID = "armada-realm-migrate"
CLIENT_SECRET = "test-secret"
TOKEN_PATH = f"/auth/realms/{REALM}/protocol/openid-connect/token"
REALM_PATH = f"/auth/admin/realms/{REALM}"
# Each fixture migration posts here, so the fake records which ran and in what order.
PROBE_PATH = "/probe"
# Keycloak keeps attributes it derives itself whatever an update sends.
BUILT_IN_ATTRIBUTES = {"cibaInterval": "5"}


class FakeRealm:
    """One realm's attributes behind the token endpoint and the realm's admin API. As in
    Keycloak, an update that names attributes replaces every attribute except the built-in ones,
    and any other field it sends is merged."""

    def __init__(self, attributes: dict[str, str] | None = None) -> None:
        self.fields: dict[str, object] = {"realm": REALM}
        self.attributes = BUILT_IN_ATTRIBUTES | (attributes or {})
        self.probes: list[str] = []

    def revision(self) -> str | None:
        return self.attributes.get(REVISION_ATTRIBUTE)

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        path = request.url.path
        if path == TOKEN_PATH:
            return httpx2.Response(200, json={"access_token": "token", "expires_in": 300})
        if path.startswith(f"{REALM_PATH}{PROBE_PATH}/"):
            self.probes.append(path.rpartition("/")[2])
            return httpx2.Response(204)
        if path != REALM_PATH:
            return httpx2.Response(404)
        if request.method == "GET":
            return httpx2.Response(200, json=self.fields | {"attributes": self.attributes})
        if request.method == "PUT":
            update = cast(dict[str, object], json.loads(request.content))
            attributes = update.pop("attributes", None)
            if isinstance(attributes, dict):
                self.attributes = BUILT_IN_ATTRIBUTES | cast(dict[str, str], attributes)
            self.fields |= update
            return httpx2.Response(204)
        return httpx2.Response(405)

    def client(self) -> KeycloakAdminClient:
        return KeycloakAdminClient(
            base_url=BASE_URL,
            realm=REALM,
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            transport=httpx2.MockTransport(self.handle),
        )


def write_migration(versions: Path, name: str, body: str) -> None:
    (versions / name).write_text(body, encoding="utf-8")


def probe_migration(versions: Path, revision: str) -> None:
    """A migration that only reports that it ran."""
    write_migration(
        versions,
        f"{revision}_probe.py",
        f'revision = "{revision}"\n\n\n'
        "async def upgrade(keycloak):\n"
        f'    await keycloak.request("POST", "{PROBE_PATH}/{revision}")\n',
    )


async def run(realm: FakeRealm, versions: Path) -> list[str]:
    async with realm.client() as keycloak:
        return await migrate_realm(keycloak, versions)


@pytest.fixture
def versions(tmp_path: Path) -> Path:
    folder = tmp_path / "versions"
    folder.mkdir()
    return folder


# Applying migrations


async def test_a_baseline_realm_gets_every_migration_in_number_order(versions: Path) -> None:
    for revision in ("0002", "0001", "0003"):
        probe_migration(versions, revision)
    realm = FakeRealm()

    applied = await run(realm, versions)

    assert applied == ["0001", "0002", "0003"]
    assert realm.probes == ["0001", "0002", "0003"]
    assert realm.revision() == "0003"


async def test_a_realm_part_way_gets_only_the_later_migrations(versions: Path) -> None:
    for revision in ("0001", "0002", "0003"):
        probe_migration(versions, revision)
    realm = FakeRealm({REVISION_ATTRIBUTE: "0001"})

    applied = await run(realm, versions)

    assert applied == ["0002", "0003"]
    assert realm.probes == ["0002", "0003"]
    assert realm.revision() == "0003"


async def test_running_again_applies_nothing(versions: Path) -> None:
    probe_migration(versions, "0001")
    realm = FakeRealm()
    await run(realm, versions)

    applied = await run(realm, versions)

    assert applied == []
    assert realm.probes == ["0001"]


async def test_no_migrations_leaves_a_baseline_realm_unrecorded(versions: Path) -> None:
    realm = FakeRealm()

    applied = await run(realm, versions)

    assert applied == []
    assert realm.revision() is None


async def test_a_migration_that_replaces_attributes_still_leaves_its_revision_recorded(
    versions: Path,
) -> None:
    write_migration(
        versions,
        "0001_replace_attributes.py",
        'revision = "0001"\n\n\n'
        "async def upgrade(keycloak):\n"
        '    await keycloak.request("PUT", "", {"attributes": {"only": "this"}})\n',
    )
    realm = FakeRealm()

    await run(realm, versions)

    assert realm.revision() == "0001"


# A realm the migrations do not name


async def test_a_realm_ahead_of_every_migration_is_left_as_it_is(versions: Path) -> None:
    probe_migration(versions, "0001")
    realm = FakeRealm({REVISION_ATTRIBUTE: "9999"})

    applied = await run(realm, versions)

    assert applied == []
    assert realm.probes == []
    assert realm.revision() == "9999"


async def test_a_realm_at_a_revision_between_the_migrations_is_refused(versions: Path) -> None:
    probe_migration(versions, "0001")
    probe_migration(versions, "0003")
    realm = FakeRealm({REVISION_ATTRIBUTE: "0002"})

    with pytest.raises(MigrationError):
        await run(realm, versions)
    assert realm.probes == []


# A failing migration


async def test_a_failing_migration_keeps_the_last_success_and_stops_the_run(
    versions: Path,
) -> None:
    probe_migration(versions, "0001")
    write_migration(
        versions,
        "0002_fails.py",
        'revision = "0002"\n\n\nasync def upgrade(keycloak):\n    raise RuntimeError("refused")\n',
    )
    probe_migration(versions, "0003")
    realm = FakeRealm()

    with pytest.raises(RuntimeError):
        await run(realm, versions)

    assert realm.probes == ["0001"]
    assert realm.revision() == "0001"


# Migration files


@pytest.mark.parametrize(
    ("name", "body"),
    [
        ("1_too_short.py", 'revision = "1"\n\nasync def upgrade(keycloak):\n    pass\n'),
        ("0001-dashed.py", 'revision = "0001"\n\nasync def upgrade(keycloak):\n    pass\n'),
        ("0001_mismatch.py", 'revision = "0002"\n\nasync def upgrade(keycloak):\n    pass\n'),
        ("0001_no_revision.py", "async def upgrade(keycloak):\n    pass\n"),
        ("0001_no_upgrade.py", 'revision = "0001"\n'),
    ],
)
def test_a_malformed_migration_file_is_refused(versions: Path, name: str, body: str) -> None:
    write_migration(versions, name, body)

    with pytest.raises(MigrationError):
        load_migrations(versions)


def test_two_migrations_with_one_revision_are_refused(versions: Path) -> None:
    write_migration(versions, "0001_a.py", 'revision = "0001"\n\nasync def upgrade(k):\n    pass\n')
    write_migration(versions, "0001_b.py", 'revision = "0001"\n\nasync def upgrade(k):\n    pass\n')

    with pytest.raises(MigrationError):
        load_migrations(versions)


def test_the_folders_init_file_is_not_a_migration(versions: Path) -> None:
    write_migration(versions, "__init__.py", '"""Realm migrations."""\n')
    probe_migration(versions, "0001")

    assert [migration.revision for migration in load_migrations(versions)] == ["0001"]


# Realm attributes


async def test_setting_realm_attributes_keeps_the_others() -> None:
    realm = FakeRealm({REVISION_ATTRIBUTE: "0001", "other": "kept"})

    async with realm.client() as keycloak:
        await set_realm_attributes(keycloak, {"added": "new", "other": "changed"})

    assert realm.attributes == BUILT_IN_ATTRIBUTES | {
        REVISION_ATTRIBUTE: "0001",
        "other": "changed",
        "added": "new",
    }
