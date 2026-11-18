"""add email context (gmail access on oauth_accounts + opportunity_email_context)

Revision ID: d5a7c3e9b1f2
Revises: c2f4a9b1e7d3
Create Date: 2026-11-13 13:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'd5a7c3e9b1f2'
down_revision: Union[str, Sequence[str], None] = 'c2f4a9b1e7d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Idempotent guards: dev databases may have been bootstrapped from
    # db_init_scripts/init.sql, so only add what is missing.
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    oauth_columns = {c['name'] for c in inspector.get_columns('oauth_accounts')}
    for name, column in (
        ('refresh_token_enc', sa.Column('refresh_token_enc', sa.Text(), nullable=True)),
        ('granted_scopes', sa.Column('granted_scopes', sa.Text(), nullable=True)),
        ('google_email', sa.Column('google_email', sa.String(), nullable=True)),
        ('gmail_connected_at', sa.Column('gmail_connected_at', sa.DateTime(timezone=True), nullable=True)),
        ('gmail_status', sa.Column('gmail_status', sa.String(), nullable=True)),
    ):
        if name not in oauth_columns:
            op.add_column('oauth_accounts', column)

    if 'opportunity_email_context' not in inspector.get_table_names():
        op.create_table(
            'opportunity_email_context',
            sa.Column('id', postgresql.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
            sa.Column('user_id', postgresql.UUID(as_uuid=False), nullable=False),
            sa.Column('opportunity_id', postgresql.UUID(as_uuid=False), nullable=False),
            sa.Column('source', sa.String(), nullable=True),
            sa.Column('status', sa.String(), nullable=False, server_default='ok'),
            sa.Column('contact_emails', postgresql.ARRAY(sa.String()), nullable=False, server_default='{}'),
            sa.Column('messages', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default='[]'),
            sa.Column('synced_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
            sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['opportunity_id'], ['opportunities.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index(
            'uq_opportunity_email_context_user_opp',
            'opportunity_email_context',
            ['user_id', 'opportunity_id'],
            unique=True,
        )


def downgrade() -> None:
    op.drop_index('uq_opportunity_email_context_user_opp', table_name='opportunity_email_context')
    op.drop_table('opportunity_email_context')
    for name in ('gmail_status', 'gmail_connected_at', 'google_email', 'granted_scopes', 'refresh_token_enc'):
        op.drop_column('oauth_accounts', name)

