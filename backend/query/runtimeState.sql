-- name: runtimeState.now
SELECT CLOCK_TIMESTAMP() AS "nowDt";

-- name: runtimeState.consumeHopNonce
INSERT INTO T_HOP_NONCE
     ( KEY_ID
     , NONCE_ID
     , EXPIRE_DT
     )
VALUES ( :keyId
       , :nonceId
       , :expireDt
       )
ON CONFLICT (KEY_ID, NONCE_ID) DO NOTHING
RETURNING EXPIRE_DT AS "expireDt";

-- name: runtimeState.pruneHopNonces
DELETE
  FROM T_HOP_NONCE
 WHERE (KEY_ID, NONCE_ID) IN ( SELECT KEY_ID
                                    , NONCE_ID
                                 FROM T_HOP_NONCE
                                WHERE EXPIRE_DT <= :nowDt
                                ORDER BY EXPIRE_DT
                                       , KEY_ID
                                       , NONCE_ID
                                LIMIT 32
                                FOR UPDATE SKIP LOCKED
                             );

-- name: runtimeState.reserveRateLimit
INSERT INTO T_RATE_LIMIT
     ( BUCKET_ID
     , WINDOW_START_DT
     , HIT_CNT
     , BLOCK_EXPIRE_DT
     , EXPIRE_DT
     )
VALUES ( :bucketId
       , :nowDt
       , 1
       , :blockExpireDt
       , :expireDt
       )
ON CONFLICT (BUCKET_ID) DO UPDATE
   SET WINDOW_START_DT = CASE WHEN T_RATE_LIMIT.EXPIRE_DT <= :nowDt THEN EXCLUDED.WINDOW_START_DT
                              ELSE T_RATE_LIMIT.WINDOW_START_DT
                         END
     , HIT_CNT = CASE WHEN T_RATE_LIMIT.EXPIRE_DT <= :nowDt THEN 1
                      ELSE T_RATE_LIMIT.HIT_CNT + 1
                 END
     , BLOCK_EXPIRE_DT = CASE WHEN T_RATE_LIMIT.EXPIRE_DT <= :nowDt THEN EXCLUDED.BLOCK_EXPIRE_DT
                              WHEN T_RATE_LIMIT.HIT_CNT + 1 >= :hitLimitCnt THEN T_RATE_LIMIT.EXPIRE_DT
                              ELSE NULL
                         END
     , EXPIRE_DT = CASE WHEN T_RATE_LIMIT.EXPIRE_DT <= :nowDt THEN EXCLUDED.EXPIRE_DT
                        ELSE T_RATE_LIMIT.EXPIRE_DT
                   END
 WHERE T_RATE_LIMIT.EXPIRE_DT <= :nowDt
    OR ( ( T_RATE_LIMIT.BLOCK_EXPIRE_DT IS NULL
           OR T_RATE_LIMIT.BLOCK_EXPIRE_DT <= :nowDt
         )
         AND T_RATE_LIMIT.HIT_CNT < :hitLimitCnt
       )
RETURNING WINDOW_START_DT AS "windowStartDt";

-- name: runtimeState.rateLimitExpiry
SELECT EXPIRE_DT AS "expireDt"
  FROM T_RATE_LIMIT
 WHERE BUCKET_ID = :bucketId;

-- name: runtimeState.releaseRateLimit
UPDATE T_RATE_LIMIT
   SET HIT_CNT = HIT_CNT - 1
     , BLOCK_EXPIRE_DT = NULL
 WHERE BUCKET_ID = :bucketId
   AND WINDOW_START_DT = :windowStartDt
   AND HIT_CNT > 0;

-- name: runtimeState.pruneRateLimits
DELETE
  FROM T_RATE_LIMIT
 WHERE BUCKET_ID IN ( SELECT BUCKET_ID
                        FROM T_RATE_LIMIT
                       WHERE EXPIRE_DT <= :nowDt
                       ORDER BY EXPIRE_DT
                              , BUCKET_ID
                       LIMIT 32
                       FOR UPDATE SKIP LOCKED
                    );

-- name: runtimeState.lockRefreshGraceCapacity
SELECT PG_ADVISORY_XACT_LOCK(2074196001);

-- name: runtimeState.pruneRefreshGrace
DELETE
  FROM T_REFRESH_GRACE
 WHERE EXPIRE_DT <= :nowDt;

-- name: runtimeState.trimRefreshGrace
DELETE
  FROM T_REFRESH_GRACE
 WHERE TOKEN_JTI_ID IN ( SELECT TOKEN_JTI_ID
                           FROM T_REFRESH_GRACE
                          ORDER BY EXPIRE_DT DESC
                                 , TOKEN_JTI_ID DESC
                         OFFSET :maxEntryCnt
                       );

-- name: runtimeState.insertRefreshGrace
INSERT INTO T_REFRESH_GRACE
     ( TOKEN_JTI_ID
     , ACCESS_JTI_ID
     , REFRESH_JTI_ID
     , ISSUE_DT
     , ACCESS_MIN_CNT
     , REFRESH_MIN_CNT
     , EXPIRE_DT
     )
VALUES ( :tokenJtiId
       , :accessJtiId
       , :refreshJtiId
       , :issueDt
       , :accessMinCnt
       , :refreshMinCnt
       , :expireDt
       );

-- name: runtimeState.readRefreshGrace
SELECT ACCESS_JTI_ID AS "accessJtiId"
     , REFRESH_JTI_ID AS "refreshJtiId"
     , ISSUE_DT AS "issueDt"
     , ACCESS_MIN_CNT AS "accessMinCnt"
     , REFRESH_MIN_CNT AS "refreshMinCnt"
  FROM T_REFRESH_GRACE
 WHERE TOKEN_JTI_ID = :tokenJtiId
   AND EXPIRE_DT > :nowDt;

-- name: runtimeState.deleteRefreshGrace
DELETE
  FROM T_REFRESH_GRACE
 WHERE TOKEN_JTI_ID = :tokenJtiId
    OR REFRESH_JTI_ID = :tokenJtiId;
