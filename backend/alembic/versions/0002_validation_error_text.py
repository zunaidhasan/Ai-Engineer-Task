"""Widen validation_errors.expected/actual to TEXT.

Duplicate-match evidence (and other validation details) can exceed 256 characters;
PostgreSQL enforces VARCHAR length while SQLite did not, so processing failed on Postgres.
Batch mode keeps the migration portable across PostgreSQL and SQLite.
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_validation_error_text"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("validation_errors", schema=None) as batch_op:
        batch_op.alter_column("expected", existing_type=sa.String(256), type_=sa.Text(), nullable=True)
        batch_op.alter_column("actual", existing_type=sa.String(256), type_=sa.Text(), nullable=True)


def downgrade() -> None:
    with op.batch_alter_table("validation_errors", schema=None) as batch_op:
        batch_op.alter_column("actual", existing_type=sa.Text(), type_=sa.String(256), nullable=True)
        batch_op.alter_column("expected", existing_type=sa.Text(), type_=sa.String(256), nullable=True)
