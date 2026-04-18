"""Increase opportunity amount precision

Revision ID: b7e4a2f91c3d
Revises: 5f42c265747b
Create Date: 2026-04-18 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b7e4a2f91c3d'
down_revision: Union[str, Sequence[str], None] = '5f42c265747b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.alter_column(
        'opportunities',
        'amount',
        existing_type=sa.Numeric(precision=10, scale=2),
        type_=sa.Numeric(precision=18, scale=2),
        existing_nullable=True,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.alter_column(
        'opportunities',
        'amount',
        existing_type=sa.Numeric(precision=18, scale=2),
        type_=sa.Numeric(precision=10, scale=2),
        existing_nullable=True,
    )
