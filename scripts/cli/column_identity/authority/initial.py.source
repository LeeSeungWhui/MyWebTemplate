"""Create the initial v2 schema, including the isolated sample tables.

Revision: 0001_v2_initial
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_v2_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "t_data",
        sa.Column(
            "data_no",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            nullable=False,
        ),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("data_nm", sa.Text(), nullable=False),
        sa.Column("data_desc", sa.Text(), nullable=True),
        sa.Column("stat_cd", sa.Text(), nullable=False),
        sa.Column("amt", sa.Numeric(), nullable=True),
        sa.Column("tag_json", sa.Text(), nullable=True),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=True,
        ),
        sa.PrimaryKeyConstraint("data_no"),
    )
    op.create_table(
        "t_request_idempotency",
        sa.Column("scope_tp", sa.Text(), nullable=False),
        sa.Column("idempotency_key", sa.Text(), nullable=False),
        sa.Column("status_cd", sa.Text(), nullable=False),
        sa.Column("payload_digest", sa.Text(), nullable=False),
        sa.Column("response_json", sa.Text(), nullable=True),
        sa.Column("expires_at_ms", sa.BigInteger(), nullable=False),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "upd_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("scope_tp", "idempotency_key"),
    )
    op.create_table(
        "t_sample_admin_user",
        sa.Column(
            "user_no",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            nullable=False,
        ),
        sa.Column("user_nm", sa.Text(), nullable=False),
        sa.Column("user_eml", sa.Text(), nullable=False),
        sa.Column("role_cd", sa.Text(), nullable=False),
        sa.Column("stat_cd", sa.Text(), nullable=False),
        sa.Column(
            "notify_email", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column(
            "notify_sms", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column(
            "notify_push", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column("profile_img_url", sa.Text(), nullable=True),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("user_no"),
        sa.UniqueConstraint("user_eml"),
    )
    op.create_table(
        "t_sample_config",
        sa.Column("config_key", sa.Text(), nullable=False),
        sa.Column("config_json", sa.Text(), nullable=False),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "upd_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("config_key"),
    )
    op.create_table(
        "t_sample_form_submit",
        sa.Column(
            "form_no",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            nullable=False,
        ),
        sa.Column("user_nm", sa.Text(), nullable=False),
        sa.Column("user_eml", sa.Text(), nullable=False),
        sa.Column("phone_txt", sa.Text(), nullable=False),
        sa.Column("category_cd", sa.Text(), nullable=False),
        sa.Column("start_dt", sa.Text(), nullable=False),
        sa.Column("end_dt", sa.Text(), nullable=False),
        sa.Column("budget_range_txt", sa.Text(), nullable=False),
        sa.Column("requirement_txt", sa.Text(), nullable=True),
        sa.Column("feature_json", sa.Text(), nullable=True),
        sa.Column("ref_url", sa.Text(), nullable=True),
        sa.Column("attach_nm", sa.Text(), nullable=True),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("form_no"),
    )
    op.create_table(
        "t_sample_task",
        sa.Column(
            "task_no",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            nullable=False,
        ),
        sa.Column("data_nm", sa.Text(), nullable=False),
        sa.Column("data_desc", sa.Text(), nullable=True),
        sa.Column("owner_nm", sa.Text(), nullable=True),
        sa.Column("stat_cd", sa.Text(), nullable=False),
        sa.Column("amt", sa.REAL(), nullable=True),
        sa.Column("attach_nm", sa.Text(), nullable=True),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("task_no"),
    )
    op.create_table(
        "t_test_transaction",
        sa.Column(
            "id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False
        ),
        sa.Column("value", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("value"),
    )
    op.create_table(
        "t_token",
        sa.Column("state_tp", sa.String(length=32), nullable=False),
        sa.Column("token_jti", sa.String(length=191), nullable=False),
        sa.Column("expires_at_ms", sa.BigInteger(), nullable=False),
        sa.Column("token_payload_json", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("state_tp", "token_jti"),
    )
    op.create_table(
        "t_user",
        sa.Column(
            "user_no",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            nullable=False,
        ),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("user_pw", sa.Text(), nullable=False),
        sa.Column("user_nm", sa.Text(), nullable=True),
        sa.Column("user_eml", sa.Text(), nullable=True),
        sa.Column("role_cd", sa.Text(), nullable=True),
        sa.Column(
            "notify_email", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column(
            "notify_sms", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column(
            "notify_push", sa.Integer(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column(
            "auth_version", sa.BigInteger(), server_default=sa.text("0"), nullable=False
        ),
        sa.PrimaryKeyConstraint("user_no"),
        sa.UniqueConstraint("user_id"),
    )
    op.create_table(
        "t_user_log",
        sa.Column("log_id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("req_id", sa.Text(), nullable=True),
        sa.Column("req_mthd", sa.Text(), nullable=False),
        sa.Column("req_path", sa.Text(), nullable=False),
        sa.Column("res_cd", sa.Integer(), nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
        sa.Column("sql_cnt", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("client_ip", sa.Text(), nullable=True),
        sa.Column("ip_loc_txt", sa.Text(), nullable=True),
        sa.Column("ip_loc_src", sa.Text(), nullable=True),
        sa.Column(
            "reg_dt",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("log_id"),
    )
    op.create_table(
        "t_password_reset_token",
        sa.Column("token_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("created_at_ms", sa.BigInteger(), nullable=False),
        sa.Column("expires_at_ms", sa.BigInteger(), nullable=False),
        sa.Column("used_at_ms", sa.BigInteger(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["t_user.user_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("token_hash"),
    )
    op.create_index(
        "ix_password_reset_expires",
        "t_password_reset_token",
        ["expires_at_ms"],
        unique=False,
    )
    op.create_index(
        "ux_password_reset_active_user",
        "t_password_reset_token",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("used_at_ms IS NULL"),
        sqlite_where=sa.text("used_at_ms IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("ux_password_reset_active_user", table_name="t_password_reset_token")
    op.drop_index("ix_password_reset_expires", table_name="t_password_reset_token")
    op.drop_table("t_password_reset_token")
    op.drop_table("t_user_log")
    op.drop_table("t_user")
    op.drop_table("t_token")
    op.drop_table("t_test_transaction")
    op.drop_table("t_sample_task")
    op.drop_table("t_sample_form_submit")
    op.drop_table("t_sample_config")
    op.drop_table("t_sample_admin_user")
    op.drop_table("t_request_idempotency")
    op.drop_table("t_data")
