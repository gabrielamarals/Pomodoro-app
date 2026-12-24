"""Add an idempotency key to study sessions.

Revision ID: 20260807_04
Revises: 20260807_03
Create Date: 2026-08-07
"""

from alembic import op
import sqlalchemy as sa


revision = "20260807_04"
down_revision = "20260807_03"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Revision 01 creates the current metadata on a fresh database.
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("sessions")}
    constraints = inspector.get_unique_constraints("sessions")
    if "client_session_id" not in columns:
        op.add_column("sessions", sa.Column("client_session_id", sa.String(36), nullable=True))
    if any(c["column_names"] == ["user_id", "client_session_id"] for c in constraints):
        return
    if inspector.dialect.name == "sqlite":
        op.create_index("uq_sessions_user_client_session", "sessions", ["user_id", "client_session_id"], unique=True)
    else:
        op.create_unique_constraint("uq_sessions_user_client_session", "sessions", ["user_id", "client_session_id"])


def downgrade() -> None:
    raise RuntimeError("Restore a verified backup instead of dropping session data.")
