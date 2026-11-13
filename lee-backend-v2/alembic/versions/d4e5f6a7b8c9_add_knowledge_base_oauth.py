"""add knowledge base oauth storage

Revision ID: d4e5f6a7b8c9
Revises: c2f4a9b1e7d3
Create Date: 2026-11-13 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, Sequence[str], None] = 'c2f4a9b1e7d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create OAuth client/token storage for MCP knowledge bases."""
    op.create_table(
        'knowledge_base_oauth_clients',
        sa.Column('id', sa.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('knowledge_base_id', sa.UUID(as_uuid=False), nullable=False),
        sa.Column('server_url', sa.String(), nullable=False),
        sa.Column('issuer', sa.String(), nullable=True),
        sa.Column('authorization_endpoint', sa.String(), nullable=True),
        sa.Column('token_endpoint', sa.String(), nullable=True),
        sa.Column('registration_endpoint', sa.String(), nullable=True),
        sa.Column('revocation_endpoint', sa.String(), nullable=True),
        sa.Column('client_id', sa.String(), nullable=True),
        sa.Column('client_secret_encrypted', sa.Text(), nullable=True),
        sa.Column('token_endpoint_auth_method', sa.String(), server_default='none', nullable=False),
        sa.Column('scopes', postgresql.ARRAY(sa.String()), nullable=False, server_default=sa.text("'{}'::varchar[]")),
        sa.Column('extra_authorization_params', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('metadata_json', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['knowledge_base_id'], ['organization_knowledge_bases.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'uq_knowledge_base_oauth_clients_kb',
        'knowledge_base_oauth_clients',
        ['knowledge_base_id'],
        unique=True,
    )

    op.create_table(
        'knowledge_base_oauth_tokens',
        sa.Column('id', sa.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('knowledge_base_id', sa.UUID(as_uuid=False), nullable=False),
        sa.Column('user_id', sa.UUID(as_uuid=False), nullable=False),
        sa.Column('access_token_encrypted', sa.Text(), nullable=True),
        sa.Column('refresh_token_encrypted', sa.Text(), nullable=True),
        sa.Column('token_type', sa.String(), server_default='Bearer', nullable=False),
        sa.Column('scopes', postgresql.ARRAY(sa.String()), nullable=False, server_default=sa.text("'{}'::varchar[]")),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('resource', sa.String(), nullable=True),
        sa.Column('status', sa.String(), server_default='connected', nullable=False),
        sa.Column('last_error', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['knowledge_base_id'], ['organization_knowledge_bases.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'uq_knowledge_base_oauth_tokens_kb_user',
        'knowledge_base_oauth_tokens',
        ['knowledge_base_id', 'user_id'],
        unique=True,
    )


def downgrade() -> None:
    """Drop OAuth client/token storage."""
    op.drop_index('uq_knowledge_base_oauth_tokens_kb_user', table_name='knowledge_base_oauth_tokens')
    op.drop_table('knowledge_base_oauth_tokens')
    op.drop_index('uq_knowledge_base_oauth_clients_kb', table_name='knowledge_base_oauth_clients')
    op.drop_table('knowledge_base_oauth_clients')
