"""Canonical SQLAlchemy schema for unquoted PostgreSQL identifiers.

SQL files spell identifiers in uppercase; PostgreSQL stores them in lowercase.
"""

from sqlalchemy import (
    BigInteger,
    Boolean,
    CHAR,
    Column,
    DateTime,
    Identity,
    Index,
    Integer,
    MetaData,
    Numeric,
    String,
    Table,
    Text,
    false,
    func,
    text,
)

metadata = MetaData()


user = Table(
    "t_user",
    metadata,
    Column("user_id", Text, primary_key=True),
    Column("password_hash_txt", Text, nullable=False),
    Column("user_nm", Text, nullable=False),
    Column("email_txt", Text, nullable=False),
    Column("role_cd", Text, nullable=False, server_default=text("'user'")),
    Column("email_notify_yn", Boolean, nullable=False, server_default=false()),
    Column("sms_notify_yn", Boolean, nullable=False, server_default=false()),
    Column("push_notify_yn", Boolean, nullable=False, server_default=false()),
    Column("auth_version_cnt", BigInteger, nullable=False, server_default=text("0")),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("update_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

userLog = Table(
    "t_user_log",
    metadata,
    Column("log_id", Text, primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("req_id", Text),
    Column("req_method_cd", Text, nullable=False),
    Column("req_path_txt", Text, nullable=False),
    Column("res_cd", Integer, nullable=False),
    Column("latency_ms_cnt", Integer, nullable=False),
    Column("sql_cnt", Integer, nullable=False, server_default=text("0")),
    Column("client_ip_txt", Text),
    Column("ip_loc_txt", Text),
    Column("ip_loc_src_cd", Text),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_user_log_user_id_insert_dt", userLog.c.user_id, userLog.c.insert_dt)

task = Table(
    "t_task",
    metadata,
    Column("task_id", BigInteger, Identity(), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("task_nm", Text, nullable=False),
    Column("task_desc", Text, nullable=False, server_default=text("''")),
    Column("task_st", Text, nullable=False),
    Column("task_amt", Numeric, nullable=False, server_default=text("0")),
    Column("tag_json", Text, nullable=False, server_default=text("'[]'")),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("update_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_task_user_id_insert_dt", task.c.user_id, task.c.insert_dt)

tokenRevocation = Table(
    "t_token_revocation",
    metadata,
    Column("token_jti_id", String(191), primary_key=True),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_token_revocation_expire_dt", tokenRevocation.c.expire_dt)

requestIdempotency = Table(
    "t_request_idempotency",
    metadata,
    Column("scope_id", Text, primary_key=True),
    Column("idempotency_id", Text, primary_key=True),
    Column("request_st", Text, nullable=False),
    Column("payload_digest_txt", Text, nullable=False),
    Column("response_json", Text),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("update_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
Index("ix_request_idempotency_expire_dt", requestIdempotency.c.expire_dt)

passwordResetToken = Table(
    "t_password_reset_token",
    metadata,
    Column("token_hash_id", CHAR(64), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("insert_dt", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("expire_dt", DateTime(timezone=True), nullable=False),
    Column("use_dt", DateTime(timezone=True)),
)
Index("ix_password_reset_token_expire_dt", passwordResetToken.c.expire_dt)
Index(
    "ux_password_reset_token_user_id",
    passwordResetToken.c.user_id,
    unique=True,
    postgresql_where=passwordResetToken.c.use_dt.is_(None),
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
