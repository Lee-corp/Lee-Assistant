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
    # Defensive drop: check for existing indices/constraints on source_id
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    
    # Drop any unique constraint that includes 'source_id'
    unique_constraints = inspector.get_unique_constraints('opportunity_raw_data')
    for constraint in unique_constraints:
        if 'source_id' in constraint['column_names']:
            op.drop_constraint(constraint['name'], 'opportunity_raw_data', type_='unique')
    
    # Re-inspect as dropping constraints often automatically drops associated indices
    inspector = sa.inspect(conn)
    
    # Drop any remaining index that includes 'source_id'
    indexes = inspector.get_indexes('opportunity_raw_data')
    for idx in indexes:
        if 'source_id' in idx['column_names']:
            op.drop_index(idx['name'], table_name='opportunity_raw_data')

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
    # Defensive drop of foreign key
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    fks = inspector.get_foreign_keys('opportunity_raw_data')
    for fk in fks:
        if 'opportunity_id' in fk['referred_columns'] or 'opportunity_id' in fk['constrained_columns']:
             op.drop_constraint(fk['name'], 'opportunity_raw_data', type_='foreignkey')
    
    op.create_unique_constraint(op.f('UQ_opportunity_raw_data_source_id'), 'opportunity_raw_data', ['source_id'], postgresql_nulls_not_distinct=False)
    op.create_index(op.f('IDX_opportunity_raw_data_source_id'), 'opportunity_raw_data', ['source_id'], unique=False)
    op.drop_column('opportunity_raw_data', 'opportunity_id')

    op.alter_column('opportunities', 'close_date',
               existing_type=postgresql.TIMESTAMP(),
               nullable=False)
    op.alter_column('opportunities', 'stage',
               existing_type=sa.VARCHAR(),
               nullable=False)
