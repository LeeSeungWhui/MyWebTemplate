-- name: common.ping
SELECT USER_ID AS "userId"
  FROM T_USER
 LIMIT 1;

-- name: common.userAccessLogInsert
INSERT INTO T_USER_LOG
     ( LOG_ID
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
VALUES ( :logId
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
