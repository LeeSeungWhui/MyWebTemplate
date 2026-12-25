"""업무 테이블을 T_DATA에서 T_TASK로 옮긴다. 업무 번호·금액·태그·등록 시각은 하나도 잃지 않는다."""

import sqlalchemy as sa
from alembic import op

revision = "0007_task_axis"
down_revision = "0006_user_axis"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """새 테이블을 만들어 행과 번호 순서를 옮긴 뒤 이전 테이블을 지운다."""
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
    copyTasks()
    continueTaskIds()
    op.drop_table("t_data")
    op.create_index("ix_task_user_id_insert_dt", "t_task", ["user_id", "insert_dt"])


def copyTasks() -> None:
    """
    REG_DT는 시간대가 없으므로 서버 TimeZone의 시각으로 읽는다. 수정 시각은 남아 있지 않아 등록 시각과 같게 둔다.
    태그는 JSON 배열이면 원소를 그대로, 아니면 이전 API와 같이 쉼표로 나눠 문자열 배열로 옮긴다.
    잠금은 복사와 삭제 사이에 들어온 행이 사라지는 것을 막는다.
    """
    op.execute("LOCK TABLE T_DATA IN ACCESS EXCLUSIVE MODE")
    op.execute("""
        INSERT INTO T_TASK (TASK_ID, USER_ID, TASK_NM, TASK_DESC, TASK_ST, TASK_AMT, TAG_JSON, INSERT_DT, UPDATE_DT)
        SELECT DATA_NO
             , USER_ID
             , DATA_NM
             , COALESCE(DATA_DESC, '')
             , STAT_CD
             , COALESCE(AMT, 0)
             , COALESCE(
                   CASE WHEN TAG_JSON IS JSON ARRAY
                        THEN ( SELECT '[' || STRING_AGG(
                                          CASE WHEN JSON_TYPEOF(TAG) = 'string' THEN CAST(TAG AS TEXT)
                                               ELSE CAST(TO_JSON(CAST(TAG AS TEXT)) AS TEXT)
                                          END, ', ' ORDER BY TAG_ORD) || ']'
                                 FROM JSON_ARRAY_ELEMENTS(CAST(TAG_JSON AS JSON)) WITH ORDINALITY AS TAGS (TAG, TAG_ORD) )
                        ELSE ( SELECT '[' || STRING_AGG(CAST(TO_JSON(TRIM(TAG)) AS TEXT), ', ' ORDER BY TAG_ORD) || ']'
                                 FROM STRING_TO_TABLE(TAG_JSON, ',') WITH ORDINALITY AS TAGS (TAG, TAG_ORD)
                                WHERE TRIM(TAG) <> '' )
                   END, '[]')
             , COALESCE(REG_DT AT TIME ZONE CURRENT_SETTING('TimeZone'), CURRENT_TIMESTAMP)
             , COALESCE(REG_DT AT TIME ZONE CURRENT_SETTING('TimeZone'), CURRENT_TIMESTAMP)
          FROM T_DATA
    """)


def continueTaskIds() -> None:
    """이미 발급한 번호는 지운 업무의 것까지 다시 쓰지 않는다."""
    op.execute("""
        SELECT SETVAL(
                   PG_GET_SERIAL_SEQUENCE('t_task', 'task_id'),
                   GREATEST(
                       COALESCE(PG_SEQUENCE_LAST_VALUE(CAST(PG_GET_SERIAL_SEQUENCE('t_data', 'data_no') AS REGCLASS)), 0),
                       COALESCE(MAX(TASK_ID), 0)
                   ) + 1,
                   FALSE
               )
          FROM T_TASK
    """)


def downgrade() -> None:
    """채우기 전 NULL과 원래 태그 표기는 복원할 수 없으므로 pg_dump 백업으로 되돌린다."""
    raise NotImplementedError("0007_task_axis is irreversible; restore from a pg_dump backup")
