"""Agreements belong to users: the server now records them against the signed-in caller's user ID.

Every existing row holds an ID a client made up before sign-in existed, which is no user, so they
are deleted and everyone accepts the current documents once more. user_id still has no foreign
key, because foreign keys stay inside a domain and users belong to auth.

Downgrading changes nothing: the deleted rows cannot be restored.
"""

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Legal (legal)
    op.execute("DELETE FROM agreements")


def downgrade() -> None:
    pass
