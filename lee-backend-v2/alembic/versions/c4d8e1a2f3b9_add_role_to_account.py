"""Add role to accounts

Revision ID: c4d8e1a2f3b9
Revises: b7e4a2f91c3d
Create Date: 2026-04-27 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c4d8e1a2f3b9'
down_revision: Union[str, Sequence[str], None] = 'b7e4a2f91c3d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    user_role = sa.Enum('user', 'admin', name='user_role')
    user_role.create(op.get_bind(), checkfirst=True)
    op.add_column(
        'accounts',
        sa.Column('role', user_role, nullable=False, server_default='user'),
    )


def downgrade() -> None:
    op.drop_column('accounts', 'role')
    sa.Enum(name='user_role').drop(op.get_bind(), checkfirst=True)
