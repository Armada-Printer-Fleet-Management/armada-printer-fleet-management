"""The installation's brand: one row in brands, its colours in brand_palettes and its logos in
brand_logos, each one row per theme. Logos are kept in the database so one transaction saves the
whole brand; each is at most 256 KB."""

from uuid import UUID

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

_COLOURS = (
    "primary",
    "primary_foreground",
    "accent",
    "accent_foreground",
    "background",
    "foreground",
    "card",
    "secondary",
    "sidebar",
    "muted_foreground",
    "border",
)


def _brand_id() -> sa.Column[UUID]:
    return sa.Column(
        "brand_id", sa.Uuid(), sa.ForeignKey("brands.id", ondelete="CASCADE"), primary_key=True
    )


def upgrade() -> None:
    # Brand (brand)
    op.create_table(
        "brands",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.Text()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_table(
        "brand_palettes",
        _brand_id(),
        sa.Column("theme", sa.Uuid(), primary_key=True),
        *(sa.Column(colour, sa.Text(), nullable=False) for colour in _COLOURS),
    )
    op.create_table(
        "brand_logos",
        _brand_id(),
        sa.Column("theme", sa.Uuid(), primary_key=True),
        sa.Column("format", sa.Uuid(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("brand_logos")
    op.drop_table("brand_palettes")
    op.drop_table("brands")
