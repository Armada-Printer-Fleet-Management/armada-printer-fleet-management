"""Every installation has a General queue, which nobody owns.

- printer_queues.user_id becomes nullable. A queue without an owner is one the system provides.
- The General queue is added, unless the development seed already added it.
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Queues (queue)
    op.alter_column("printer_queues", "user_id", existing_type=sa.Uuid(), nullable=True)
    # The ID is GENERAL_QUEUE_ID in core_domain.queue, written out because a migration
    # must keep doing the same thing when the code changes.
    op.execute(
        "INSERT INTO printer_queues (id, name, type, is_active, requires_approval)"
        " VALUES ('00000000-0000-4000-8000-000000000401', 'General', 'general', true, true)"
        " ON CONFLICT (id) DO NOTHING"
    )


def downgrade() -> None:
    # The old schema cannot hold a queue without an owner.
    op.execute("DELETE FROM printer_queues WHERE user_id IS NULL")
    op.alter_column("printer_queues", "user_id", existing_type=sa.Uuid(), nullable=False)
