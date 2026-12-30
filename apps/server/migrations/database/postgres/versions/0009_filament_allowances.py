"""Filament is charged in dollars: users have a balance, and an allowance that tops it up.

- filament_balances is added, holding each user's current balance.
- filament_ledger_entries records cost and new_balance in dollars. amount_g stays as a record of
  weight, now optional, and entries gain their material and who granted a one-time allocation.
- filament_allocations becomes a user's one recurring allowance: an amount in dollars, how often
  it repeats and when it is next due.
- periods is removed, since a range of dates cannot say how often an allowance repeats.

No released code reads or writes these tables, so they are expected to be empty. Grams cannot be
turned into dollars, so columns that change unit are replaced rather than renamed. Either
direction then fails, changing nothing, if the ledger or allocations hold rows.
"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Filament Allocation (filament)
    op.create_table(
        "filament_balances",
        # No foreign key: users belong to auth.
        sa.Column("user_id", sa.Uuid(), primary_key=True),
        sa.Column("balance", sa.Numeric(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )

    op.add_column(
        "filament_ledger_entries", sa.Column("filament_material_id", sa.Uuid(), nullable=True)
    )
    op.create_foreign_key(
        "filament_ledger_entries_filament_material_id_fkey",
        "filament_ledger_entries",
        "filament_materials",
        ["filament_material_id"],
        ["id"],
    )
    op.add_column(
        "filament_ledger_entries", sa.Column("granted_by_user_id", sa.Uuid(), nullable=True)
    )
    op.alter_column(
        "filament_ledger_entries", "amount_g", existing_type=sa.Numeric(), nullable=True
    )
    # Signed: deductions are negative.
    op.add_column("filament_ledger_entries", sa.Column("cost", sa.Numeric(), nullable=False))
    op.drop_column("filament_ledger_entries", "balance_after_g")
    op.add_column("filament_ledger_entries", sa.Column("new_balance", sa.Numeric(), nullable=False))

    # Dropping period_id drops its foreign key too.
    op.drop_column("filament_allocations", "period_id")
    op.drop_column("filament_allocations", "granted_g")
    op.drop_column("filament_allocations", "source")
    op.drop_column("filament_allocations", "expires_at")
    op.add_column("filament_allocations", sa.Column("amount", sa.Numeric(), nullable=False))
    op.add_column("filament_allocations", sa.Column("frequency", sa.Uuid(), nullable=False))
    op.add_column("filament_allocations", sa.Column("next_grant_on", sa.Date(), nullable=False))
    op.create_unique_constraint(
        "filament_allocations_user_id_key", "filament_allocations", ["user_id"]
    )

    op.drop_table("periods")


def downgrade() -> None:
    op.create_table(
        "periods",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint("ends_on >= starts_on", name="periods_ends_after_start"),
    )

    op.drop_constraint("filament_allocations_user_id_key", "filament_allocations", type_="unique")
    op.drop_column("filament_allocations", "next_grant_on")
    op.drop_column("filament_allocations", "frequency")
    op.drop_column("filament_allocations", "amount")
    op.add_column("filament_allocations", sa.Column("period_id", sa.Uuid(), nullable=False))
    op.add_column("filament_allocations", sa.Column("granted_g", sa.Numeric(), nullable=False))
    op.add_column("filament_allocations", sa.Column("source", sa.Text(), nullable=False))
    op.add_column(
        "filament_allocations", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_foreign_key(
        "filament_allocations_period_id_fkey",
        "filament_allocations",
        "periods",
        ["period_id"],
        ["id"],
    )

    op.drop_column("filament_ledger_entries", "new_balance")
    op.add_column(
        "filament_ledger_entries", sa.Column("balance_after_g", sa.Numeric(), nullable=False)
    )
    op.drop_column("filament_ledger_entries", "cost")
    op.alter_column(
        "filament_ledger_entries", "amount_g", existing_type=sa.Numeric(), nullable=False
    )
    op.drop_column("filament_ledger_entries", "granted_by_user_id")
    op.drop_column("filament_ledger_entries", "filament_material_id")

    op.drop_table("filament_balances")
