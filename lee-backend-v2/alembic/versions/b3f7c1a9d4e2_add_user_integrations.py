"""add user integrations, integration flags and onboarding completion

Revision ID: b3f7c1a9d4e2
Revises: f3b8d5a2c7e9
Create Date: 2026-10-09 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID


# revision identifiers, used by Alembic.
revision: str = 'b3f7c1a9d4e2'
down_revision: Union[str, Sequence[str], None] = 'f3b8d5a2c7e9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Per-user integration toggles
    op.create_table('user_integrations',
    sa.Column('id', sa.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('user_id', sa.UUID(as_uuid=False), nullable=False),
    sa.Column('integration_key', sa.String(), nullable=False),
    sa.Column('is_enabled', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('uq_user_integrations_user_key', 'user_integrations', ['user_id', 'integration_key'], unique=True)

    # Global (admin-managed) runtime switches
    op.create_table('integration_flags',
    sa.Column('id', sa.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('integration_key', sa.String(), nullable=False),
    sa.Column('is_enabled', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('updated_by', sa.String(), nullable=True),
    sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('uq_integration_flags_key', 'integration_flags', ['integration_key'], unique=True)

    # Onboarding completion (per user, device independent)
    op.add_column('users', sa.Column('onboarding_completed_at', sa.DateTime(), nullable=True))

    # Existing users have already onboarded — only new users should see the
    # new integrations step.
    op.execute('UPDATE users SET onboarding_completed_at = now() WHERE onboarding_completed_at IS NULL')


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'onboarding_completed_at')
    op.drop_index('uq_integration_flags_key', table_name='integration_flags')
    op.drop_table('integration_flags')
    op.drop_index('uq_user_integrations_user_key', table_name='user_integrations')
    op.drop_table('user_integrations')
