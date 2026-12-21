# Writes the development data in api/infrastructure/dev_data.py into the development database.
# Run after the migrations by the dev stack's migrate service; never by a deployment. Rows that
# already exist are left alone, so it is safe to rerun.
"""Seed the development database. Reads the DB_* environment variables."""

from dataclasses import fields

import sqlalchemy as sa
from core_domain.brand import BrandPalette
from sqlalchemy.dialects.postgresql import insert

from api.common.settings import database_url
from api.infrastructure.dev_data import (
    STUB_FLEET_SECTION_ID,
    stub_brand,
    stub_files,
    stub_fleet_sections,
    stub_print_jobs,
    stub_printer_queues,
    stub_printers,
    stub_users,
)
from api.infrastructure.enum_ids import (
    BRAND_THEME_IDS,
    FILE_SCAN_STATUS_CLEAN_ID,
    FILE_TYPE_IDS,
    FLEET_ACCESS_POLICY_STAFF_ONLY_ID,
    IMAGE_FORMAT_IDS,
    PRINT_JOB_STATUS_IDS,
    PRINTER_QUEUE_ROLE_IDS,
    USER_ROLE_IDS,
    USER_STATUS_IDS,
)

Rows = list[dict[str, object]]

_BRAND_COLOURS = tuple(field.name for field in fields(BrandPalette))


def _table(name: str, *columns: str) -> sa.TableClause:
    clauses: list[sa.ColumnClause[object]] = [sa.column(column) for column in columns]
    return sa.table(name, *clauses)


_users = _table(
    "users",
    "id",
    "identity_provider_ref",
    "email",
    "first_name",
    "last_name",
    "role",
    "status",
    "created_at",
    "updated_at",
)
_brands = _table("brands", "id", "name", "created_at", "updated_at")
_brand_palettes = _table("brand_palettes", "brand_id", "theme", *_BRAND_COLOURS)
_brand_logos = _table("brand_logos", "brand_id", "theme", "format", "content")
_fleet_sections = _table("fleet_sections", "id", "name", "access_policy")
_printer_queues = _table(
    "printer_queues",
    "id",
    "name",
    "type",
    "description",
    "user_id",
    "is_active",
    "max_jobs_per_user",
    "requires_approval",
    "join_code_hash",
    "created_at",
    "updated_at",
)
_printer_queue_memberships = _table(
    "printer_queue_memberships",
    "printer_queue_id",
    "user_id",
    "role",
    "expires_at",
    "created_at",
    "updated_at",
)
_printers = _table(
    "printers", "id", "name", "fleet_section_id", "model", "external_printer_ref", "is_enabled"
)
_printer_capabilities = _table(
    "printer_capabilities",
    "printer_id",
    "build_volume_x_mm",
    "build_volume_y_mm",
    "build_volume_z_mm",
    "nozzle_diameter_mm",
    "filament_diameter_mm",
)
_files = _table(
    "files",
    "id",
    "user_id",
    "filename",
    "file_type",
    "size_bytes",
    "storage_key",
    "sha256",
    "scan_status",
    "created_at",
    "updated_at",
)
_print_jobs = _table(
    "print_jobs",
    "id",
    "user_id",
    "printer_queue_id",
    "file_id",
    "status",
    "status_reason",
    "printer_id",
    "user_notes",
    "created_at",
    "updated_at",
)


def _user_rows() -> Rows:
    return [
        {
            "id": user.id.value,
            "identity_provider_ref": user.identity_provider_ref,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": USER_ROLE_IDS[user.role],
            "status": USER_STATUS_IDS[user.status],
            "created_at": user.created_at,
            "updated_at": user.updated_at,
        }
        for user in stub_users()
    ]


def _fleet_section_rows() -> Rows:
    return [
        {"id": section.id, "name": section.name, "access_policy": FLEET_ACCESS_POLICY_STAFF_ONLY_ID}
        for section in stub_fleet_sections()
    ]


def _printer_queue_rows() -> Rows:
    return [
        {
            "id": queue.id.value,
            "name": queue.name,
            "type": queue.type,
            "description": queue.description,
            "user_id": queue.user_id.value if queue.user_id else None,
            "is_active": queue.is_active,
            "max_jobs_per_user": queue.max_jobs_per_user,
            "requires_approval": queue.requires_approval,
            "join_code_hash": queue.join_code_hash,
            "created_at": queue.created_at,
            "updated_at": queue.updated_at,
        }
        for queue in stub_printer_queues()
    ]


def _printer_queue_membership_rows() -> Rows:
    return [
        {
            "printer_queue_id": queue.id.value,
            "user_id": membership.user_id.value,
            "role": PRINTER_QUEUE_ROLE_IDS[membership.role],
            "expires_at": membership.expires_at,
            "created_at": queue.created_at,
            "updated_at": queue.updated_at,
        }
        for queue in stub_printer_queues()
        for membership in queue.memberships
    ]


def _printer_rows() -> Rows:
    # A printer's status, current job and progress are reported by the printer server, not stored.
    return [
        {
            "id": printer.id.value,
            "name": printer.name,
            "fleet_section_id": STUB_FLEET_SECTION_ID,
            "model": printer.model,
            "external_printer_ref": str(printer.id.value),
            "is_enabled": True,
        }
        for printer in stub_printers()
    ]


def _printer_capability_rows() -> Rows:
    return [
        {"printer_id": printer.id.value, **vars(printer.capabilities)}
        for printer in stub_printers()
    ]


def _file_rows() -> Rows:
    return [
        {
            "id": file.id.value,
            "user_id": file.user_id.value,
            "filename": file.filename,
            "file_type": FILE_TYPE_IDS[file.file_type],
            "size_bytes": file.size_bytes,
            "storage_key": file.storage_key(),
            "sha256": file.sha256,
            "scan_status": FILE_SCAN_STATUS_CLEAN_ID,
            "created_at": file.created_at,
            "updated_at": file.updated_at,
        }
        for file in stub_files()
    ]


def _print_job_rows() -> Rows:
    return [
        {
            "id": job.id.value,
            "user_id": job.user_id.value,
            "printer_queue_id": job.printer_queue_id.value if job.printer_queue_id else None,
            "file_id": job.file_id.value if job.file_id else None,
            "status": PRINT_JOB_STATUS_IDS[job.status],
            "status_reason": job.status_reason,
            "printer_id": job.printer_id.value if job.printer_id else None,
            "user_notes": job.user_notes,
            "created_at": job.created_at,
            "updated_at": job.updated_at,
        }
        for job in stub_print_jobs()
    ]


def _brand_rows() -> Rows:
    brand = stub_brand()
    return [
        {
            "id": brand.id.value,
            "name": brand.name,
            "created_at": brand.created_at,
            "updated_at": brand.updated_at,
        }
    ]


def _brand_palette_rows() -> Rows:
    brand = stub_brand()
    if brand.palettes is None:
        return []
    themes = {"light": brand.palettes.light, "dark": brand.palettes.dark}
    return [
        {
            "brand_id": brand.id.value,
            "theme": BRAND_THEME_IDS[theme],
            **{colour: getattr(palette, colour) for colour in _BRAND_COLOURS},
        }
        for theme, palette in themes.items()
    ]


def _brand_logo_rows() -> Rows:
    brand = stub_brand()
    if brand.logo is None:
        return []
    images = {"light": brand.logo.light, "dark": brand.logo.dark}
    return [
        {
            "brand_id": brand.id.value,
            "theme": BRAND_THEME_IDS[theme],
            "format": IMAGE_FORMAT_IDS[image.format],
            "content": image.content,
        }
        for theme, image in images.items()
        if image
    ]


# Parents before the rows that refer to them.
SEED: list[tuple[sa.TableClause, Rows]] = [
    (_users, _user_rows()),
    (_fleet_sections, _fleet_section_rows()),
    (_printer_queues, _printer_queue_rows()),
    (_printer_queue_memberships, _printer_queue_membership_rows()),
    (_printers, _printer_rows()),
    (_printer_capabilities, _printer_capability_rows()),
    (_files, _file_rows()),
    (_print_jobs, _print_job_rows()),
    (_brands, _brand_rows()),
    (_brand_palettes, _brand_palette_rows()),
    (_brand_logos, _brand_logo_rows()),
]


def seed(engine: sa.Engine) -> int:
    """Inserts every seed row that is missing and returns how many were inserted."""
    inserted = 0
    with engine.begin() as connection:
        for table, rows in SEED:
            # Counted from RETURNING, since a multi-row insert's rowcount is not reliable. Each
            # table's key is its first column: id, or printer_id for a printer's capabilities.
            key = table.c[0]
            statement = insert(table).values(rows).on_conflict_do_nothing().returning(key)
            inserted += len(connection.execute(statement).all())
    return inserted


if __name__ == "__main__":
    engine = sa.create_engine(database_url())
    print(f"dev seed: inserted {seed(engine)} rows")
    engine.dispose()
