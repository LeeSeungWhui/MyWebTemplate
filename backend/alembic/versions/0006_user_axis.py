"""T_USER의 이름·타입·기본키를 정리한다. USER_ID가 유일한 계정 식별자이자 기본키가 된다."""

import sqlalchemy as sa
from alembic import op

revision = "0006_user_axis"
down_revision = "0005_runtime_ledgers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """빈 값을 먼저 채운 뒤 이름·타입을 바꾸고, 마지막에 기본키를 USER_ID로 옮긴다."""
    fillRequiredValues()
    renameColumns()
    convertNotifyFlags()
    addLifecycleColumns()
    promoteUserId()


def fillRequiredValues() -> None:
    """NULL과 공백만 USER_ID로 채우고 이미 있는 값은 그대로 둔다. 메일 수신 주소의 기존 대체 규칙과 같다."""
    op.execute("UPDATE T_USER SET USER_NM = USER_ID WHERE USER_NM IS NULL OR BTRIM(USER_NM) = ''")
    op.execute("UPDATE T_USER SET USER_EML = USER_ID WHERE USER_EML IS NULL OR BTRIM(USER_EML) = ''")
    op.execute("UPDATE T_USER SET ROLE_CD = 'user' WHERE ROLE_CD IS NULL OR BTRIM(ROLE_CD) = ''")
    op.alter_column("t_user", "user_nm", nullable=False)
    op.alter_column("t_user", "user_eml", nullable=False)
    op.alter_column("t_user", "role_cd", nullable=False, server_default=sa.text("'user'"))


def renameColumns() -> None:
    """저장 의미를 접미사로 드러낸다."""
    for before, after in (
        ("user_pw", "password_hash_txt"),
        ("user_eml", "email_txt"),
        ("auth_version", "auth_version_cnt"),
        ("notify_email", "email_notify_yn"),
        ("notify_sms", "sms_notify_yn"),
        ("notify_push", "push_notify_yn"),
    ):
        op.alter_column("t_user", before, new_column_name=after)


def convertNotifyFlags() -> None:
    """정수 기본값은 BOOLEAN으로 바뀌지 않으므로 먼저 지운다. 0이 아닌 값은 모두 켜짐이다."""
    for column in ("email_notify_yn", "sms_notify_yn", "push_notify_yn"):
        op.alter_column("t_user", column, server_default=None)
        op.alter_column(
            "t_user", column, type_=sa.Boolean(), server_default=sa.false(), postgresql_using=f"({column} <> 0)",
        )


def addLifecycleColumns() -> None:
    """기존 계정의 실제 가입 시각은 남아 있지 않으므로 두 시각 모두 이 리비전의 적용 시각이다."""
    for column in ("insert_dt", "update_dt"):
        op.add_column(
            "t_user", sa.Column(column, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )


def promoteUserId() -> None:
    """USER_NO를 지우면 기본키와 시퀀스도 사라진다. 소비자가 없던 번호이므로 옮기지 않는다."""
    op.drop_column("t_user", "user_no")
    op.drop_constraint("t_user_user_id_key", "t_user", type_="unique")
    op.create_primary_key("t_user_pkey", "t_user", ["user_id"])


def downgrade() -> None:
    """지운 USER_NO와 채우기 전 NULL은 복원할 수 없으므로 pg_dump 백업으로 되돌린다."""
    raise NotImplementedError("0006_user_axis is irreversible; restore from a pg_dump backup")
