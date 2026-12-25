"""Drop the demo tables whose APIs and services were removed."""

from alembic import op

revision = "0004_drop_demo_tables"
down_revision = "0003_bff_session_store"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Remove the five demo tables. Their rows are not kept."""
    op.drop_table("t_test_transaction")
    op.drop_table("t_sample_task")
    op.drop_table("t_sample_form_submit")
    op.drop_table("t_sample_config")
    op.drop_table("t_sample_admin_user")


def downgrade() -> None:
    """Refuse to recreate empty demo tables; restore a pg_dump backup instead."""
    raise NotImplementedError("0004_drop_demo_tables is irreversible; restore from a pg_dump backup")
