"""런타임 원장 4개의 이름과 시각 타입을 정리한다. 폐기한 리프레시 토큰은 반드시 옮긴다."""

import sqlalchemy as sa
from alembic import op

revision = "0005_runtime_ledgers"
down_revision = "0004_drop_demo_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """폐기 토큰과 재설정 토큰은 옮기고, 멱등 원장은 비우며, 접근 로그는 제자리에서 바꾼다."""
    replaceTokenLedger()
    replacePasswordResetLedger()
    recreateIdempotencyLedger()
    normalizeUserLog()


def replaceTokenLedger() -> None:
    """폐기 행을 잃으면 이미 폐기한 토큰이 되살아난다. 같은 jti가 여러 상태로 있으면 가장 늦은 만료를 남긴다."""
    op.create_table(
        "t_token_revocation",
        sa.Column("token_jti_id", sa.String(191), primary_key=True),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.execute("""
        INSERT INTO T_TOKEN_REVOCATION (TOKEN_JTI_ID, EXPIRE_DT)
        SELECT TOKEN_JTI, TO_TIMESTAMP(MAX(EXPIRES_AT_MS) / 1000.0)
          FROM T_TOKEN
         GROUP BY TOKEN_JTI
    """)
    op.drop_table("t_token")
    op.create_index("ix_token_revocation_expire_dt", "t_token_revocation", ["expire_dt"])


def replacePasswordResetLedger() -> None:
    """메일로 보낸 링크가 계속 동작하도록 행을 옮긴다. T_USER 외래키는 다시 만들지 않는다."""
    op.rename_table("t_password_reset_token", "t_password_reset_token_old")
    op.execute("ALTER INDEX T_PASSWORD_RESET_TOKEN_PKEY RENAME TO T_PASSWORD_RESET_TOKEN_OLD_PKEY")
    op.create_table(
        "t_password_reset_token",
        sa.Column("token_hash_id", sa.CHAR(64), primary_key=True),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("insert_dt", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expire_dt", sa.DateTime(timezone=True), nullable=False),
        sa.Column("use_dt", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute("""
        INSERT INTO T_PASSWORD_RESET_TOKEN (TOKEN_HASH_ID, USER_ID, INSERT_DT, EXPIRE_DT, USE_DT)
        SELECT TOKEN_HASH
             , USER_ID
             , TO_TIMESTAMP(CREATED_AT_MS / 1000.0)
             , TO_TIMESTAMP(EXPIRES_AT_MS / 1000.0)
             , TO_TIMESTAMP(USED_AT_MS / 1000.0)
          FROM T_PASSWORD_RESET_TOKEN_OLD
    """)
    op.drop_table("t_password_reset_token_old")
    op.create_index("ix_password_reset_token_expire_dt", "t_password_reset_token", ["expire_dt"])
    op.create_index(
        "ux_password_reset_token_user_id", "t_password_reset_token", ["user_id"],
        unique=True, postgresql_where=sa.text("use_dt IS NULL"),
    )


def recreateIdempotencyLedger() -> None:
    """24시간짜리 재시도 기록은 옮기지 않는다. 배포 직전의 키를 다시 보내면 새 요청으로 처리된다."""
    op.drop_table("t_request_idempotency")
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


def normalizeUserLog() -> None:
    """시간대 없는 REG_DT는 DB TimeZone의 지역 시각으로 저장되어 있으므로 같은 시간대로 해석한다."""
    for before, after in (
        ("req_mthd", "req_method_cd"),
        ("req_path", "req_path_txt"),
        ("latency_ms", "latency_ms_cnt"),
        ("client_ip", "client_ip_txt"),
        ("ip_loc_src", "ip_loc_src_cd"),
        ("reg_dt", "insert_dt"),
    ):
        op.alter_column("t_user_log", before, new_column_name=after)
    op.alter_column("t_user_log", "insert_dt", server_default=None)
    op.alter_column(
        "t_user_log", "insert_dt", type_=sa.DateTime(timezone=True), server_default=sa.func.now(),
        postgresql_using="INSERT_DT AT TIME ZONE CURRENT_SETTING('TimeZone')",
    )
    op.create_index("ix_user_log_user_id_insert_dt", "t_user_log", ["user_id", "insert_dt"])


def downgrade() -> None:
    """비운 멱등 원장과 버린 컬럼은 복원할 수 없으므로 pg_dump 백업으로 되돌린다."""
    raise NotImplementedError("0005_runtime_ledgers is irreversible; restore from a pg_dump backup")
