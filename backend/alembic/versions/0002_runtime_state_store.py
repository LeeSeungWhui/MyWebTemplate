"""Create PostgreSQL-backed nonce, rate-limit and refresh-grace stores."""

import sqlalchemy as sa
from alembic import op

revision = "0002_runtime_state_store"
down_revision = "0001_v2_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create the three runtime stores and their expiry indexes."""
    op.create_table(
        "t_hop_nonce",
        sa.Column("key_id", sa.String(64), primary_key=True),
        sa.Column("nonce_id", sa.String(32), primary_key=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "t_rate_limit",
        sa.Column("bucket_id", sa.String(64), primary_key=True),
        sa.Column("window_start_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hit_cnt", sa.Integer(), nullable=False),
        sa.Column("block_expire_dt", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "t_refresh_grace",
        sa.Column("token_jti_id", sa.String(191), primary_key=True),
        sa.Column("access_jti_id", sa.String(32), nullable=False),
        sa.Column("refresh_jti_id", sa.String(32), nullable=False),
        sa.Column("issue_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("access_min_cnt", sa.Integer(), nullable=False),
        sa.Column("refresh_min_cnt", sa.Integer(), nullable=False),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
    )
    for table in ("hop_nonce", "rate_limit", "refresh_grace"):
        op.create_index(f"ix_{table}_expire_dt", f"t_{table}", ["expire_dt"])


def downgrade() -> None:
    """Drop only the runtime stores owned by this revision."""
    op.drop_table("t_refresh_grace")
    op.drop_table("t_rate_limit")
    op.drop_table("t_hop_nonce")
