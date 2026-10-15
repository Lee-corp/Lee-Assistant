"""add mcp oauth storage

Revision ID: c2f4a9b1e7d3
Revises: f1a2b3c4d5e6
Create Date: 2026-10-15 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'c2f4a9b1e7d3'
down_revision: Union[str, Sequence[str], None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the MCP OAuth client/token storage table.

    Schema matches py-key-value-aio's ``PostgreSQLStore`` so its
    ``auto_create`` can be disabled and the table is managed by migrations.
    """
    op.create_table(
        'mcp_oauth_storage',
        sa.Column('collection', sa.Text(), nullable=False),
        sa.Column('key', sa.Text(), nullable=False),
        sa.Column('value', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('ttl', sa.Float(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('collection', 'key'),
    )
    op.create_index(
        'idx_mcp_oauth_storage_expires_at',
        'mcp_oauth_storage',
        ['expires_at'],
        postgresql_where=sa.text('expires_at IS NOT NULL'),
    )


def downgrade() -> None:
    """Drop the MCP OAuth storage table."""
    op.drop_index('idx_mcp_oauth_storage_expires_at', table_name='mcp_oauth_storage')
    op.drop_table('mcp_oauth_storage')
