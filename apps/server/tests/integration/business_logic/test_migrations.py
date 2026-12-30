"""Runs the migrations and the dev seed against a real Postgres. Each test uses the throwaway
database from the engine fixture, because downgrading must not touch the shared one."""

from pathlib import Path
from uuid import UUID, uuid4

import sqlalchemy as sa
from alembic import command
from alembic.config import Config

from dev_seed import SEED, seed

ALEMBIC_INI = Path(__file__).parents[3] / "alembic.ini"
# A merged migration is never edited, so the tables this revision creates never change.
REVISION_0001_TABLES = {
    "users",
    "audit_logs",
    "files",
    "printer_queues",
    "printer_queue_tags",
    "printer_queue_memberships",
    "print_jobs",
    "print_job_events",
    "fleet_sections",
    "staff_section_assignments",
    "printers",
    "tags",
    "printer_tags",
    "print_server_instances",
    "printer_events",
    "periods",
    "filament_materials",
    "filament_allocations",
    "filament_ledger_entries",
    "notifications",
    "broadcasts",
    "notification_preferences",
}


def tables(engine: sa.Engine) -> set[str]:
    return set(sa.inspect(engine).get_table_names()) - {"alembic_version"}


def test_revision_0001_creates_the_initial_tables(engine: sa.Engine) -> None:
    command.upgrade(Config(ALEMBIC_INI), "0001")
    assert tables(engine) == REVISION_0001_TABLES


def test_downgrade_from_head_removes_every_table(engine: sa.Engine) -> None:
    config = Config(ALEMBIC_INI)

    command.upgrade(config, "head")
    assert tables(engine)

    command.downgrade(config, "base")
    assert tables(engine) == set()


def test_seed_inserts_each_row_once(engine: sa.Engine) -> None:
    command.upgrade(Config(ALEMBIC_INI), "head")

    # The migrations have already added the General queue.
    assert seed(engine) == sum(len(rows) for _, rows in SEED) - 1
    assert seed(engine) == 0
    with engine.connect() as connection:
        for table, rows in SEED:
            count = connection.execute(sa.select(sa.func.count()).select_from(table)).scalar()
            assert count == len(rows)


_GENERAL = "00000000-0000-4000-8000-000000000401"


def general_queues(engine: sa.Engine) -> list[sa.RowMapping]:
    with engine.connect() as connection:
        result = connection.execute(
            sa.text(
                "SELECT id, name, type, user_id, is_active, requires_approval FROM printer_queues"
                " WHERE name = 'General'"
            )
        )
        return list(result.mappings())


def test_revision_0006_adds_an_ownerless_general_queue(engine: sa.Engine) -> None:
    command.upgrade(Config(ALEMBIC_INI), "0006")

    assert [dict(row) for row in general_queues(engine)] == [
        {
            "id": UUID(_GENERAL),
            "name": "General",
            "type": "general",
            "user_id": None,
            "is_active": True,
            "requires_approval": True,
        }
    ]


def test_revision_0006_keeps_a_general_queue_that_already_exists(engine: sa.Engine) -> None:
    config = Config(ALEMBIC_INI)
    command.upgrade(config, "0006-1")
    owner = uuid4()
    with engine.begin() as connection:
        connection.execute(
            sa.text(
                "INSERT INTO printer_queues (id, name, type, user_id, is_active, requires_approval)"
                " VALUES (:id, 'General', 'general', :owner, false, false)"
            ),
            {"id": _GENERAL, "owner": owner},
        )

    command.upgrade(config, "0006")

    [general] = general_queues(engine)
    assert (general["user_id"], general["is_active"]) == (owner, False)


def test_revision_0006_downgrades_with_an_ownerless_queue(engine: sa.Engine) -> None:
    config = Config(ALEMBIC_INI)
    command.upgrade(config, "0006")

    command.downgrade(config, "0006-1")

    columns = {
        column["name"]: column for column in sa.inspect(engine).get_columns("printer_queues")
    }
    assert columns["user_id"]["nullable"] is False
    assert general_queues(engine) == []


def nullable_columns(engine: sa.Engine, table: str) -> dict[str, bool]:
    """Each column's name, and whether it may be null."""
    return {column["name"]: column["nullable"] for column in sa.inspect(engine).get_columns(table)}


def test_revision_0009_records_ledger_entries_in_dollars(engine: sa.Engine) -> None:
    command.upgrade(Config(ALEMBIC_INI), "0009")

    assert nullable_columns(engine, "filament_ledger_entries") == {
        "id": False,
        "user_id": False,
        "print_job_id": True,
        "filament_material_id": True,
        "granted_by_user_id": True,
        "entry_type": False,
        "amount_g": True,
        "cost": False,
        "new_balance": False,
        "reason": False,
        "created_at": False,
    }


def test_revision_0009_makes_an_allocation_one_recurring_allowance(engine: sa.Engine) -> None:
    command.upgrade(Config(ALEMBIC_INI), "0009")

    assert nullable_columns(engine, "filament_allocations") == {
        "id": False,
        "user_id": False,
        "amount": False,
        "frequency": False,
        "next_grant_on": False,
        "created_at": False,
        "updated_at": False,
    }
    unique = sa.inspect(engine).get_unique_constraints("filament_allocations")
    assert [constraint["column_names"] for constraint in unique] == [["user_id"]]
