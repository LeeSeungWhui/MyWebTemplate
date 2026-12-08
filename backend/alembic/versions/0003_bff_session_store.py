"""Create the private BFF session store and revocation ledger."""

import sqlalchemy as sa
from alembic import op

revision = "0003_bff_session_store"
down_revision = "0002_runtime_state_store"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create the encrypted session and revocation tables with their lookup indexes."""
    op.create_table(
        "t_bff_session",
        sa.Column("session_id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("family_id", sa.String(64), nullable=False),
        sa.Column("generation_cnt", sa.Integer(), nullable=False),
        sa.Column("ciphertext_txt", sa.Text(), nullable=False),
        sa.Column("aead_key_id", sa.String(64), nullable=False),
        sa.Column("idle_expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("update_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "t_bff_session_revocation",
        sa.Column("scope_cd", sa.String(32), primary_key=True),
        sa.Column("target_id", sa.String(191), primary_key=True),
        sa.Column("reason_cd", sa.String(64), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    for column in ("user_id", "family_id", "expire_dt"):
        op.create_index(f"ix_bff_session_{column}", "t_bff_session", [column])
    op.create_index("ix_bff_session_revocation_expire_dt", "t_bff_session_revocation", ["expire_dt"])


def downgrade() -> None:
    """Remove only the two stores owned by this revision."""
    op.drop_table("t_bff_session_revocation")
    op.drop_table("t_bff_session")
