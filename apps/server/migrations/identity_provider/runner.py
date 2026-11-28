"""Brings the identity provider's own configuration up to this image's newest migration.

An identity provider keeps settings of its own, such as Keycloak's realm, that the database
migrations cannot reach. Each provider has a folder here, `<provider>/versions/`, of numbered
migrations, and a RevisionStore that records the last one applied inside the provider itself, so
the record travels with the provider's own data.

A provider at a revision this image does not know was migrated by a newer version. It is left as
it is rather than failing, the same as migrate.py does for the database.
"""

import importlib.util
import re
import sys
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol, cast

# What a provider set up from its baseline configuration is at before any migration.
BASELINE_REVISION = "0000"
_FILE_NAME = re.compile(r"^(\d{4})_\w+\.py$")


class MigrationError(Exception):
    pass


class RevisionStore(Protocol):
    """Where a provider records its last applied migration."""

    @property
    def description(self) -> str:
        """What is being migrated, for messages, such as "the Keycloak realm"."""
        ...

    async def revision(self) -> str | None:
        """The last revision recorded, or None for a provider still at its baseline."""
        ...

    async def record(self, revision: str) -> None: ...


@dataclass(frozen=True)
class Migration:
    revision: str
    # Handed the provider's own client, which only that provider's migrations know how to use.
    upgrade: Callable[..., Awaitable[None]]


def _load(path: Path, revision: str) -> Migration:
    spec = importlib.util.spec_from_file_location(f"{path.parent.name}_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise MigrationError(f"{path.name} cannot be loaded")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    declared = cast(object, getattr(module, "revision", None))
    if declared != revision:
        raise MigrationError(f"{path.name} must declare revision = {revision!r}")
    upgrade = cast(object, getattr(module, "upgrade", None))
    if not callable(upgrade):
        raise MigrationError(f"{path.name} has no upgrade function")
    return Migration(revision, cast(Callable[..., Awaitable[None]], upgrade))


def load_migrations(versions: Path) -> list[Migration]:
    """The migrations in versions, in the order they apply."""
    migrations: list[Migration] = []
    for path in sorted(versions.glob("*.py")):
        if path.name == "__init__.py":
            continue
        match = _FILE_NAME.match(path.name)
        if match is None:
            raise MigrationError(f"{path.name} is not named NNNN_<slug>.py")
        migrations.append(_load(path, match.group(1)))
    revisions = [migration.revision for migration in migrations]
    if len(set(revisions)) != len(revisions):
        raise MigrationError(f"two migrations share a revision: {revisions}")
    return migrations


async def migrate(client: object, store: RevisionStore, versions: Path) -> list[str]:
    """Applies every migration after the store's revision, recording each as it finishes, and
    returns the revisions applied. A migration that fails part way is run again next time, so
    each must be safe to run twice."""
    migrations = load_migrations(versions)
    current = await store.revision() or BASELINE_REVISION
    known = {migration.revision for migration in migrations} | {BASELINE_REVISION}
    if current not in known:
        if current > max(known):
            print(
                f"migrate: {store.description} is at {current}, newer than this version's "
                "migrations; leaving it as it is",
                file=sys.stderr,
            )
            return []
        raise MigrationError(f"{store.description} is at {current}, which no migration names")
    applied: list[str] = []
    for migration in migrations:
        if migration.revision <= current:
            continue
        print(
            f"migrate: applying migration {migration.revision} to {store.description}",
            file=sys.stderr,
        )
        await migration.upgrade(client)
        await store.record(migration.revision)
        applied.append(migration.revision)
    return applied
