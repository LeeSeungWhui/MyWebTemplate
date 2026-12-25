-- 공통(헬스/레디니스) 관련 쿼리가 필요할 경우 이 파일을 사용한다.
-- 현재는 사용자 접근 로그 저장 쿼리를 관리한다.

-- name: common.ping
SELECT USER_NO AS "userNo"
  FROM T_USER
 LIMIT 1;

-- name: common.userAccessLogInsert
INSERT INTO T_USER_LOG (
    LOG_ID
  , USER_ID
  , REQ_ID
  , REQ_METHOD_CD
  , REQ_PATH_TXT
  , RES_CD
  , LATENCY_MS_CNT
  , SQL_CNT
  , CLIENT_IP_TXT
  , IP_LOC_TXT
  , IP_LOC_SRC_CD
)
VALUES (
    :logId
  , :userId
  , :reqId
  , :reqMethodCd
  , :reqPathTxt
  , :resCd
  , :latencyMsCnt
  , :sqlCnt
  , :clientIpTxt
  , :ipLocTxt
  , :ipLocSrcCd
);

-- name: common.userAccessLogLocationUpdate
UPDATE T_USER_LOG
   SET IP_LOC_TXT = :ipLocTxt
     , IP_LOC_SRC_CD = :ipLocSrcCd
 WHERE LOG_ID = :logId;
