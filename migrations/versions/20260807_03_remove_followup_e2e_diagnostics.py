"""Remove follow-up end-to-end diagnostic accounts.

Revision ID: 20260807_03
Revises: 20260807_02
Create Date: 2026-08-07
"""


revision = "20260807_03"
down_revision = "20260807_02"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Keep the historical revision ID without deleting accounts during restores.
    pass


def downgrade() -> None:
    pass
