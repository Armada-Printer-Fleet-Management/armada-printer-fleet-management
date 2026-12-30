"""Join codes are stored readable, and queue names are unique.

- printer_queues.join_code_hash becomes join_code. Stored hashes are dropped, since a hash cannot be
  turned back into its code.
- No two queues may share a name, ignoring case. Fails if two already do: rename one first.
- print_jobs is indexed by queue, so one queue's jobs page newest first without a full scan.
"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None

# The previous version reads join_code_hash.
non_additive = True


def upgrade() -> None:
    # Queues (queue)
    op.drop_column("printer_queues", "join_code_hash")
    op.add_column("printer_queues", sa.Column("join_code", sa.Text(), nullable=True))
    op.create_index(
        "printer_queues_lower_name_key", "printer_queues", [sa.text("lower(name)")], unique=True
    )
    # Print Job (print_job)
    op.create_index(
        "print_jobs_printer_queue_id_created_at_id",
        "print_jobs",
        ["printer_queue_id", "created_at", "id"],
    )


def downgrade() -> None:
    op.drop_index("print_jobs_printer_queue_id_created_at_id", table_name="print_jobs")
    op.drop_index("printer_queues_lower_name_key", table_name="printer_queues")
    # Codes are dropped rather than kept in a column that says they are hashed.
    op.drop_column("printer_queues", "join_code")
    op.add_column("printer_queues", sa.Column("join_code_hash", sa.Text(), nullable=True))
