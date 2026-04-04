"""preparing creation of opp w/raw

Revision ID: e89c4c461119
Revises: 70c70a9cf035
Create Date: 2026-04-03 15:28:26.330206

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'e89c4c461119'
down_revision: Union[str, Sequence[str], None] = '70c70a9cf035'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Make stage/close_date nullable
    op.alter_column('opportunities', 'stage',
               existing_type=sa.VARCHAR(),
               nullable=True)
    op.alter_column('opportunities', 'close_date',
               existing_type=postgresql.TIMESTAMP(),
               nullable=True)

    # Add opportunity_id as NULLABLE first
    op.add_column('opportunity_raw_data',
        sa.Column('opportunity_id', sa.UUID(as_uuid=False), nullable=True))

    # Backfill: set opportunity_id by joining on source_id
    op.execute("""
        UPDATE opportunity_raw_data rd
        SET opportunity_id = o.id
        FROM opportunities o
        WHERE rd.source_id = o.source_id
    """)

    # Now make it NOT NULL
    op.alter_column('opportunity_raw_data', 'opportunity_id',
               nullable=False)

    # Clean up old source_id column
    op.drop_index(op.f('IDX_opportunity_raw_data_source_id'), table_name='opportunity_raw_data')
    op.drop_constraint(op.f('UQ_opportunity_raw_data_source_id'), 'opportunity_raw_data', type_='unique')
    op.create_foreign_key(None, 'opportunity_raw_data', 'opportunities', ['opportunity_id'], ['id'], ondelete='CASCADE')
    op.drop_column('opportunity_raw_data', 'source_id')


def downgrade() -> None:
    """Downgrade schema."""
    # Add source_id as NULLABLE first
    op.add_column('opportunity_raw_data',
        sa.Column('source_id', sa.VARCHAR(), autoincrement=False, nullable=True))

    # Backfill: set source_id by joining on opportunity_id
    op.execute("""
        UPDATE opportunity_raw_data rd
        SET source_id = o.source_id
        FROM opportunities o
        WHERE rd.opportunity_id = o.id
    """)

    # Now make it NOT NULL
    op.alter_column('opportunity_raw_data', 'source_id', nullable=False)

    # Restore old constraints and drop opportunity_id
    op.drop_constraint(None, 'opportunity_raw_data', type_='foreignkey')  # type: ignore[arg-type]
    op.create_unique_constraint(op.f('UQ_opportunity_raw_data_source_id'), 'opportunity_raw_data', ['source_id'], postgresql_nulls_not_distinct=False)
    op.create_index(op.f('IDX_opportunity_raw_data_source_id'), 'opportunity_raw_data', ['source_id'], unique=False)
    op.drop_column('opportunity_raw_data', 'opportunity_id')

    op.alter_column('opportunities', 'close_date',
               existing_type=postgresql.TIMESTAMP(),
               nullable=False)
    op.alter_column('opportunities', 'stage',
               existing_type=sa.VARCHAR(),
               nullable=False)
