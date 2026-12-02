"""Indexes print_jobs by owner, so a student's own jobs page newest first without a full scan."""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Print Job (print_job)
    op.create_index(
        "print_jobs_user_id_created_at_id",
        "print_jobs",
        ["user_id", "created_at", "id"],
    )


def downgrade() -> None:
    op.drop_index("print_jobs_user_id_created_at_id", table_name="print_jobs")
