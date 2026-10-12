"""add organization knowledge base

Revision ID: f1a2b3c4d5e6
Revises: f3b8d5a2c7e9
Create Date: 2026-10-12 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'f3b8d5a2c7e9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# create_type=False so that op.create_table() does not re-emit CREATE TYPE for
# this column; the type is created explicitly below.
provider_type_enum = postgresql.ENUM(
    'mcp', 'http_prompt', name='knowledge_base_provider_type', create_type=False
)


def upgrade() -> None:
    """Upgrade schema."""
    provider_type_enum.create(op.get_bind(), checkfirst=True)
    op.create_table(
        'organization_knowledge_bases',
        sa.Column('id', sa.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('org_id', sa.UUID(as_uuid=False), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('provider_type', provider_type_enum, nullable=False),
        sa.Column('enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('config', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_organization_knowledge_bases_org_id',
        'organization_knowledge_bases',
        ['org_id'],
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_organization_knowledge_bases_org_id', table_name='organization_knowledge_bases')
    op.drop_table('organization_knowledge_bases')
    provider_type_enum.drop(op.get_bind(), checkfirst=True)
