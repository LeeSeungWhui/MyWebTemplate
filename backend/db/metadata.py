"""Canonical SQLAlchemy schema for unquoted PostgreSQL identifiers.

SQL files spell identifiers in uppercase; PostgreSQL stores them in lowercase.
"""

from sqlalchemy import (
    BigInteger,
    CHAR,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    Numeric,
    REAL,
    String,
    Table,
    Text,
    func,
    text,
)

metadata = MetaData()


def serialType() -> BigInteger:
    """Use BIGSERIAL on PostgreSQL and SQLite's integer rowid for local tests."""
    return BigInteger().with_variant(Integer(), "sqlite")


user = Table(
    "t_user",
    metadata,
    Column("user_no", serialType(), primary_key=True),
    Column("user_id", Text, nullable=False, unique=True),
    Column("user_pw", Text, nullable=False),
    Column("user_nm", Text),
    Column("user_eml", Text),
    Column("role_cd", Text),
    Column("notify_email", Integer, nullable=False, server_default=text("0")),
    Column("notify_sms", Integer, nullable=False, server_default=text("0")),
    Column("notify_push", Integer, nullable=False, server_default=text("0")),
    Column("auth_version", BigInteger, nullable=False, server_default=text("0")),
)

userLog = Table(
    "t_user_log",
    metadata,
    Column("log_id", Text, primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("req_id", Text),
    Column("req_mthd", Text, nullable=False),
    Column("req_path", Text, nullable=False),
    Column("res_cd", Integer, nullable=False),
    Column("latency_ms", Integer, nullable=False),
    Column("sql_cnt", Integer, nullable=False, server_default=text("0")),
    Column("client_ip", Text),
    Column("ip_loc_txt", Text),
    Column("ip_loc_src", Text),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)

dashboardData = Table(
    "t_data",
    metadata,
    Column("data_no", serialType(), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("data_nm", Text, nullable=False),
    Column("data_desc", Text),
    Column("stat_cd", Text, nullable=False),
    Column("amt", Numeric),
    Column("tag_json", Text),
    Column("reg_dt", DateTime, server_default=func.current_timestamp()),
)

token = Table(
    "t_token",
    metadata,
    Column("state_tp", String(32), primary_key=True),
    Column("token_jti", String(191), primary_key=True),
    Column("expires_at_ms", BigInteger, nullable=False),
    Column("token_payload_json", Text),
)

requestIdempotency = Table(
    "t_request_idempotency",
    metadata,
    Column("scope_tp", Text, primary_key=True),
    Column("idempotency_key", Text, primary_key=True),
    Column("status_cd", Text, nullable=False),
    Column("payload_digest", Text, nullable=False),
    Column("response_json", Text),
    Column("expires_at_ms", BigInteger, nullable=False),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
    Column("upd_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)

passwordResetToken = Table(
    "t_password_reset_token",
    metadata,
    Column("token_hash", CHAR(64), primary_key=True),
    Column(
        "user_id",
        Text,
        ForeignKey("t_user.user_id", ondelete="CASCADE"),
        nullable=False,
    ),
    Column("created_at_ms", BigInteger, nullable=False),
    Column("expires_at_ms", BigInteger, nullable=False),
    Column("used_at_ms", BigInteger),
)
Index(
    "ux_password_reset_active_user",
    passwordResetToken.c.user_id,
    unique=True,
    postgresql_where=passwordResetToken.c.used_at_ms.is_(None),
    sqlite_where=passwordResetToken.c.used_at_ms.is_(None),
)
Index("ix_password_reset_expires", passwordResetToken.c.expires_at_ms)

transactionProbe = Table(
    "t_test_transaction",
    metadata,
    Column("id", serialType(), primary_key=True),
    Column("value", Text, unique=True),
)

sampleConfig = Table(
    "t_sample_config",
    metadata,
    Column("config_key", Text, primary_key=True),
    Column("config_json", Text, nullable=False),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
    Column("upd_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)

sampleTask = Table(
    "t_sample_task",
    metadata,
    Column("task_no", serialType(), primary_key=True),
    Column("data_nm", Text, nullable=False),
    Column("data_desc", Text),
    Column("owner_nm", Text),
    Column("stat_cd", Text, nullable=False),
    Column("amt", REAL),
    Column("attach_nm", Text),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)

sampleFormSubmit = Table(
    "t_sample_form_submit",
    metadata,
    Column("form_no", serialType(), primary_key=True),
    Column("user_nm", Text, nullable=False),
    Column("user_eml", Text, nullable=False),
    Column("phone_txt", Text, nullable=False),
    Column("category_cd", Text, nullable=False),
    Column("start_dt", Text, nullable=False),
    Column("end_dt", Text, nullable=False),
    Column("budget_range_txt", Text, nullable=False),
    Column("requirement_txt", Text),
    Column("feature_json", Text),
    Column("ref_url", Text),
    Column("attach_nm", Text),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)

sampleAdminUser = Table(
    "t_sample_admin_user",
    metadata,
    Column("user_no", serialType(), primary_key=True),
    Column("user_nm", Text, nullable=False),
    Column("user_eml", Text, nullable=False, unique=True),
    Column("role_cd", Text, nullable=False),
    Column("stat_cd", Text, nullable=False),
    Column("notify_email", Integer, nullable=False, server_default=text("0")),
    Column("notify_sms", Integer, nullable=False, server_default=text("0")),
    Column("notify_push", Integer, nullable=False, server_default=text("0")),
    Column("profile_img_url", Text),
    Column("reg_dt", DateTime, nullable=False, server_default=func.current_timestamp()),
)


hopNonce = Table(
    "t_hop_nonce",
    metadata,
    Column("key_id", String(64), primary_key=True),
    Column("nonce_id", String(32), primary_key=True),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
)
Index("ix_hop_nonce_expire_dt", hopNonce.c.expire_dt)

rateLimit = Table(
    "t_rate_limit",
    metadata,
    Column("bucket_id", String(64), primary_key=True),
    Column("window_start_dt", DateTime(timezone=True), nullable=False),
    Column("hit_cnt", Integer, nullable=False),
    Column("block_expire_dt", DateTime(timezone=True), nullable=True),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
)
Index("ix_rate_limit_expire_dt", rateLimit.c.expire_dt)

refreshGrace = Table(
    "t_refresh_grace",
    metadata,
    Column("token_jti_id", String(191), primary_key=True),
    Column("access_jti_id", String(32), nullable=False),
    Column("refresh_jti_id", String(32), nullable=False),
    Column("issue_dt", DateTime(timezone=True), nullable=False),
    Column("access_min_cnt", Integer, nullable=False),
    Column("refresh_min_cnt", Integer, nullable=False),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
)
Index("ix_refresh_grace_expire_dt", refreshGrace.c.expire_dt)

bffSession = Table(
    "t_bff_session",
    metadata,
    Column("session_id", String(64), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("family_id", String(64), nullable=False),
    Column("generation_cnt", Integer, nullable=False),
    Column("ciphertext_txt", Text, nullable=False),
    Column("aead_key_id", String(64), nullable=False),
    Column("idle_expire_dt", DateTime(timezone=True), nullable=False),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("update_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_bff_session_user_id", bffSession.c.user_id)
Index("ix_bff_session_family_id", bffSession.c.family_id)
Index("ix_bff_session_expire_dt", bffSession.c.expire_dt)

bffSessionRevocation = Table(
    "t_bff_session_revocation",
    metadata,
    Column("scope_cd", String(32), primary_key=True),
    Column("target_id", String(191), primary_key=True),
    Column("reason_cd", String(64), nullable=False),
    Column("user_id", Text, nullable=True),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_bff_session_revocation_expire_dt", bffSessionRevocation.c.expire_dt)
