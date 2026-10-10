"""Add chat_attachments table

Revision ID: f3b8d5a2c7e9
Revises: 96e22ee0c947
Create Date: 2026-10-09 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'f3b8d5a2c7e9'
down_revision: Union[str, Sequence[str], None] = '96e22ee0c947'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the chat_attachments table."""
    op.create_table(
        'chat_attachments',
        sa.Column('id', postgresql.UUID(as_uuid=False), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('message_id', postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column('conversation_id', postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column('filename', sa.String(), nullable=False),
        sa.Column('mime_type', sa.String(), nullable=True),
        sa.Column('size_bytes', sa.Integer(), nullable=False),
        sa.Column('extracted_text', sa.Text(), nullable=True),
        sa.Column('data', sa.LargeBinary(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['message_id'], ['message.id']),
        sa.ForeignKeyConstraint(['conversation_id'], ['conversation.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_attachments_message_id', 'chat_attachments', ['message_id'])
    op.create_index('ix_chat_attachments_conversation_id', 'chat_attachments', ['conversation_id'])


def downgrade() -> None:
    """Drop the chat_attachments table."""
    op.drop_index('ix_chat_attachments_conversation_id', table_name='chat_attachments')
    op.drop_index('ix_chat_attachments_message_id', table_name='chat_attachments')
    op.drop_table('chat_attachments')
