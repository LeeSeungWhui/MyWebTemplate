-- name: task.list
SELECT TASK_ID AS "taskId"
     , TASK_NM AS "taskNm"
     , TASK_DESC AS "taskDesc"
     , TASK_ST AS "taskSt"
     , TASK_AMT AS "taskAmt"
     , TAG_JSON AS "tagJson"
     , INSERT_DT AS "insertDt"
     , UPDATE_DT AS "updateDt"
  FROM T_TASK
 WHERE ( :q = ''
         OR LOWER(TASK_NM) LIKE LOWER(:qLike)
         OR LOWER(TASK_DESC) LIKE LOWER(:qLike)
       )
   AND USER_ID = :userId
   AND ( :taskSt = ''
         OR TASK_ST = :taskSt
       )
 ORDER BY CASE WHEN :sort = 'insert_dt_asc' THEN INSERT_DT END ASC
        , CASE WHEN :sort = 'insert_dt_desc' THEN INSERT_DT END DESC
        , CASE WHEN :sort = 'task_amt_asc' THEN TASK_AMT END ASC
        , CASE WHEN :sort = 'task_amt_desc' THEN TASK_AMT END DESC
        , CASE WHEN :sort = 'task_nm_asc' THEN TASK_NM END ASC
        , CASE WHEN :sort = 'task_nm_desc' THEN TASK_NM END DESC
        , TASK_ID DESC
 LIMIT :limit
OFFSET :offset;

-- name: task.listCount
SELECT COUNT(*) AS "totalCount"
  FROM T_TASK
 WHERE ( :q = ''
         OR LOWER(TASK_NM) LIKE LOWER(:qLike)
         OR LOWER(TASK_DESC) LIKE LOWER(:qLike)
       )
   AND USER_ID = :userId
   AND ( :taskSt = ''
         OR TASK_ST = :taskSt
       );

-- name: task.detail
SELECT TASK_ID AS "taskId"
     , TASK_NM AS "taskNm"
     , TASK_DESC AS "taskDesc"
     , TASK_ST AS "taskSt"
     , TASK_AMT AS "taskAmt"
     , TAG_JSON AS "tagJson"
     , INSERT_DT AS "insertDt"
     , UPDATE_DT AS "updateDt"
  FROM T_TASK
 WHERE TASK_ID = :taskId
   AND USER_ID = :userId;

-- name: task.createReturning
INSERT INTO T_TASK
     ( USER_ID
     , TASK_NM
     , TASK_DESC
     , TASK_ST
     , TASK_AMT
     , TAG_JSON
     )
VALUES ( :userId
       , :taskNm
       , :taskDesc
       , :taskSt
       , :taskAmt
       , :tagJson
       )
RETURNING TASK_ID AS "taskId"
        , TASK_NM AS "taskNm"
        , TASK_DESC AS "taskDesc"
        , TASK_ST AS "taskSt"
        , TASK_AMT AS "taskAmt"
        , TAG_JSON AS "tagJson"
        , INSERT_DT AS "insertDt"
        , UPDATE_DT AS "updateDt";

-- name: task.update
UPDATE T_TASK
   SET TASK_NM = CASE WHEN :setTaskNm THEN :taskNm ELSE TASK_NM END
     , TASK_DESC = CASE WHEN :setTaskDesc THEN :taskDesc ELSE TASK_DESC END
     , TASK_ST = CASE WHEN :setTaskSt THEN :taskSt ELSE TASK_ST END
     , TASK_AMT = CASE WHEN :setTaskAmt THEN :taskAmt ELSE TASK_AMT END
     , TAG_JSON = CASE WHEN :setTagJson THEN :tagJson ELSE TAG_JSON END
     , UPDATE_DT = CURRENT_TIMESTAMP
 WHERE TASK_ID = :taskId
   AND USER_ID = :userId
RETURNING TASK_ID AS "taskId"
        , TASK_NM AS "taskNm"
        , TASK_DESC AS "taskDesc"
        , TASK_ST AS "taskSt"
        , TASK_AMT AS "taskAmt"
        , TAG_JSON AS "tagJson"
        , INSERT_DT AS "insertDt"
        , UPDATE_DT AS "updateDt";

-- name: task.deleteReturning
DELETE
  FROM T_TASK
 WHERE TASK_ID = :taskId
   AND USER_ID = :userId
RETURNING TASK_ID AS "taskId";

-- name: task.statusSummary
SELECT TASK_ST AS "taskSt"
     , COUNT(*) AS "taskCnt"
     , COALESCE(SUM(TASK_AMT), 0) AS "taskAmtSum"
  FROM T_TASK
 WHERE USER_ID = :userId
 GROUP BY TASK_ST;
