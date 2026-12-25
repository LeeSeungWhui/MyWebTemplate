-- name: bffSession.lockUser
SELECT AUTH_VERSION_CNT AS "authVersionCnt"
  FROM T_USER
 WHERE USER_ID = :userId
 FOR UPDATE;

-- name: bffSession.lockSessionUser
SELECT USER_ID AS "userId"
     , AUTH_VERSION_CNT AS "authVersionCnt"
  FROM T_USER
 WHERE USER_ID = ( SELECT USER_ID
                     FROM T_BFF_SESSION
                    WHERE SESSION_ID = :sessionId
                 )
 FOR UPDATE;

-- name: bffSession.insertSession
INSERT INTO T_BFF_SESSION
     ( SESSION_ID
     , USER_ID
     , FAMILY_ID
     , GENERATION_CNT
     , CIPHERTEXT_TXT
     , AEAD_KEY_ID
     , IDLE_EXPIRE_DT
     , EXPIRE_DT
     )
VALUES ( :sessionId
       , :userId
       , :familyId
       , :generationCnt
       , :ciphertextTxt
       , :aeadKeyId
       , :idleExpireDt
       , :expireDt
       );

-- name: bffSession.lockSession
SELECT SESSION_ID AS "sessionId"
     , USER_ID AS "userId"
     , FAMILY_ID AS "familyId"
     , GENERATION_CNT AS "generationCnt"
     , CIPHERTEXT_TXT AS "ciphertextTxt"
     , AEAD_KEY_ID AS "aeadKeyId"
     , IDLE_EXPIRE_DT AS "idleExpireDt"
     , EXPIRE_DT AS "expireDt"
  FROM T_BFF_SESSION
 WHERE SESSION_ID = :sessionId
 FOR UPDATE;

-- name: bffSession.touchSession
UPDATE T_BFF_SESSION
   SET IDLE_EXPIRE_DT = :idleExpireDt
     , UPDATE_DT = :updateDt
 WHERE SESSION_ID = :sessionId;

-- name: bffSession.rotateSession
UPDATE T_BFF_SESSION
   SET GENERATION_CNT = :generationCnt
     , CIPHERTEXT_TXT = :ciphertextTxt
     , AEAD_KEY_ID = :aeadKeyId
     , IDLE_EXPIRE_DT = :idleExpireDt
     , UPDATE_DT = :updateDt
 WHERE SESSION_ID = :sessionId
   AND GENERATION_CNT = :expectedGenerationCnt
RETURNING GENERATION_CNT AS "generationCnt";

-- name: bffSession.deleteSession
DELETE
  FROM T_BFF_SESSION
 WHERE SESSION_ID = :sessionId;

-- name: bffSession.deleteFamilySessions
DELETE
  FROM T_BFF_SESSION
 WHERE FAMILY_ID = :familyId
   AND USER_ID = :userId;

-- name: bffSession.deleteUserSessions
DELETE
  FROM T_BFF_SESSION
 WHERE USER_ID = :userId;

-- name: bffSession.incrementUserAuthVersion
UPDATE T_USER
   SET AUTH_VERSION_CNT = AUTH_VERSION_CNT + 1
     , UPDATE_DT = CURRENT_TIMESTAMP
 WHERE USER_ID = :userId;

-- name: bffSession.recordRevocation
INSERT INTO T_BFF_SESSION_REVOCATION
     ( SCOPE_CD
     , TARGET_ID
     , REASON_CD
     , USER_ID
     , EXPIRE_DT
     )
VALUES ( :scopeCd
       , :targetId
       , :reasonCd
       , :userId
       , :expireDt
       )
ON CONFLICT (SCOPE_CD, TARGET_ID) DO UPDATE
   SET REASON_CD = EXCLUDED.REASON_CD
     , EXPIRE_DT = GREATEST(T_BFF_SESSION_REVOCATION.EXPIRE_DT, EXCLUDED.EXPIRE_DT);

-- name: bffSession.readRevocation
SELECT TARGET_ID AS "targetId"
  FROM T_BFF_SESSION_REVOCATION
 WHERE SCOPE_CD = :scopeCd
   AND TARGET_ID = :targetId
   AND EXPIRE_DT > :nowDt;

-- name: bffSession.pruneSessions
DELETE
  FROM T_BFF_SESSION
 WHERE SESSION_ID IN ( SELECT SESSION_ID
                         FROM T_BFF_SESSION
                        WHERE EXPIRE_DT <= :nowDt
                        ORDER BY EXPIRE_DT
                               , SESSION_ID
                        LIMIT 32
                        FOR UPDATE SKIP LOCKED
                     );

-- name: bffSession.pruneRevocations
DELETE
  FROM T_BFF_SESSION_REVOCATION
 WHERE (SCOPE_CD, TARGET_ID) IN ( SELECT SCOPE_CD
                                       , TARGET_ID
                                    FROM T_BFF_SESSION_REVOCATION
                                   WHERE EXPIRE_DT <= :nowDt
                                   ORDER BY EXPIRE_DT
                                          , SCOPE_CD
                                          , TARGET_ID
                                   LIMIT 32
                                   FOR UPDATE SKIP LOCKED
                                );
