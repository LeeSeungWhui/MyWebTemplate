"""
파일명: backend/alembic/versions/0007_task_axis.py
작성자: LSH
갱신일: 2026-12-25
설명: 제품 테이블 11개를 만드는 단일 기준 리비전. 이전 0001–0007을 합쳤으며, 운영 DB에 이미 기록된 리비전 ID를 그대로 쓴다
"""

import sqlalchemy as sa
from alembic import op

revision = "0007_task_axis"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    설명: 빈 스키마에 metadata.py와 같은 테이블·인덱스를 생성
    처리 규칙: 이미 0007_task_axis인 DB에서는 실행되지 않는다. 0001–0006에 머문 DB는 커밋 1826584의 이력으로 먼저 올린다
    갱신일: 2026-12-25
    """
    op.create_table(
        "t_user",
        sa.Column("user_id", sa.Text(), primary_key=True),
        sa.Column("password_hash_txt", sa.Text(), nullable=False),
        sa.Column("user_nm", sa.Text(), nullable=False),
        sa.Column("email_txt", sa.Text(), nullable=False),
        sa.Column("role_cd", sa.Text(), nullable=False, server_default=sa.text("'user'")),
        sa.Column("email_notify_yn", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("sms_notify_yn", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("push_notify_yn", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("auth_version_cnt", sa.BigInteger(), nullable=False, server_default=sa.text("0")),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("update_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "t_user_log",
        sa.Column("log_id", sa.Text(), primary_key=True),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("req_id", sa.Text(), nullable=True),
        sa.Column("req_method_cd", sa.Text(), nullable=False),
        sa.Column("req_path_txt", sa.Text(), nullable=False),
        sa.Column("res_cd", sa.Integer(), nullable=False),
        sa.Column("latency_ms_cnt", sa.Integer(), nullable=False),
        sa.Column("sql_cnt", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("client_ip_txt", sa.Text(), nullable=True),
        sa.Column("ip_loc_txt", sa.Text(), nullable=True),
        sa.Column("ip_loc_src_cd", sa.Text(), nullable=True),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_user_log_user_id_insert_dt", "t_user_log", ["user_id", "insert_dt"])

    op.create_table(
        "t_task",
        sa.Column("task_id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("task_nm", sa.Text(), nullable=False),
        sa.Column("task_desc", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("task_st", sa.Text(), nullable=False),
        sa.Column("task_amt", sa.Numeric(), nullable=False, server_default=sa.text("0")),
        sa.Column("tag_json", sa.Text(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("update_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_task_user_id_insert_dt", "t_task", ["user_id", "insert_dt"])

    op.create_table(
        "t_token_revocation",
        sa.Column("token_jti_id", sa.String(191), primary_key=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_token_revocation_expire_dt", "t_token_revocation", ["expire_dt"])

    op.create_table(
        "t_request_idempotency",
        sa.Column("scope_id", sa.Text(), primary_key=True),
        sa.Column("idempotency_id", sa.Text(), primary_key=True),
        sa.Column("request_st", sa.Text(), nullable=False),
        sa.Column("payload_digest_txt", sa.Text(), nullable=False),
        sa.Column("response_json", sa.Text(), nullable=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("update_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_request_idempotency_expire_dt", "t_request_idempotency", ["expire_dt"])

    op.create_table(
        "t_password_reset_token",
        sa.Column("token_hash_id", sa.CHAR(64), primary_key=True),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("use_dt", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_password_reset_token_expire_dt", "t_password_reset_token", ["expire_dt"])
    op.create_index(
        "ux_password_reset_token_user_id", "t_password_reset_token", ["user_id"],
        unique=True, postgresql_where=sa.text("use_dt IS NULL"),
    )

    op.create_table(
        "t_hop_nonce",
        sa.Column("key_id", sa.String(64), primary_key=True),
        sa.Column("nonce_id", sa.String(32), primary_key=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_hop_nonce_expire_dt", "t_hop_nonce", ["expire_dt"])

    op.create_table(
        "t_rate_limit",
        sa.Column("bucket_id", sa.String(64), primary_key=True),
        sa.Column("window_start_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hit_cnt", sa.Integer(), nullable=False),
        sa.Column("block_expire_dt", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rate_limit_expire_dt", "t_rate_limit", ["expire_dt"])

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
    op.create_index("ix_refresh_grace_expire_dt", "t_refresh_grace", ["expire_dt"])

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
    op.create_index("ix_bff_session_user_id", "t_bff_session", ["user_id"])
    op.create_index("ix_bff_session_family_id", "t_bff_session", ["family_id"])
    op.create_index("ix_bff_session_expire_dt", "t_bff_session", ["expire_dt"])

    op.create_table(
        "t_bff_session_revocation",
        sa.Column("scope_cd", sa.String(32), primary_key=True),
        sa.Column("target_id", sa.String(191), primary_key=True),
        sa.Column("reason_cd", sa.String(64), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_bff_session_revocation_expire_dt", "t_bff_session_revocation", ["expire_dt"])


def downgrade() -> None:
    """설명: 되돌리면 모든 테이블이 사라지므로 항상 거부. 복구는 pg_dump 백업으로 한다. 갱신일: 2026-12-25"""
    raise NotImplementedError("0007_task_axis is the baseline; restore from a pg_dump backup")
