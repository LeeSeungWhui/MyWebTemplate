-- name: idempotency.deleteExpired
DELETE
  FROM T_REQUEST_IDEMPOTENCY
 WHERE EXPIRE_DT <= :nowDt;

-- name: idempotency.getEntry
SELECT REQUEST_ST AS "requestSt"
     , PAYLOAD_DIGEST_TXT AS "payloadDigestTxt"
     , RESPONSE_JSON AS "responseJson"
  FROM T_REQUEST_IDEMPOTENCY
 WHERE SCOPE_ID = :scopeId
   AND IDEMPOTENCY_ID = :idempotencyId;

-- name: idempotency.claimEntry
INSERT INTO T_REQUEST_IDEMPOTENCY
     ( SCOPE_ID
     , IDEMPOTENCY_ID
     , REQUEST_ST
     , PAYLOAD_DIGEST_TXT
     , EXPIRE_DT
     )
VALUES ( :scopeId
       , :idempotencyId
       , 'pending'
       , :payloadDigestTxt
       , :expireDt
       )
ON CONFLICT (SCOPE_ID, IDEMPOTENCY_ID) DO NOTHING
RETURNING REQUEST_ST AS "requestSt";

-- name: idempotency.completeEntry
UPDATE T_REQUEST_IDEMPOTENCY
   SET REQUEST_ST = 'done'
     , RESPONSE_JSON = :responseJson
     , UPDATE_DT = CURRENT_TIMESTAMP
 WHERE SCOPE_ID = :scopeId
   AND IDEMPOTENCY_ID = :idempotencyId;
