-- name: idempotency.deleteExpired
DELETE
  FROM T_REQUEST_IDEMPOTENCY
 WHERE EXPIRES_AT_MS <= :nowMs;

-- name: idempotency.getEntry
SELECT STATUS_CD AS "statusCd"
     , PAYLOAD_DIGEST AS "payloadDigest"
     , RESPONSE_JSON AS "responseJson"
  FROM T_REQUEST_IDEMPOTENCY
 WHERE SCOPE_TP = :scopeType
   AND IDEMPOTENCY_KEY = :idempotencyKey
 LIMIT 1;

-- name: idempotency.claimEntry
INSERT INTO T_REQUEST_IDEMPOTENCY (SCOPE_TP, IDEMPOTENCY_KEY, STATUS_CD, PAYLOAD_DIGEST, EXPIRES_AT_MS)
VALUES (:scopeType, :idempotencyKey, 'pending', :payloadDigest, :expiresAtMs)
ON CONFLICT (SCOPE_TP, IDEMPOTENCY_KEY) DO NOTHING
RETURNING STATUS_CD;

-- name: idempotency.completeEntry
UPDATE T_REQUEST_IDEMPOTENCY
   SET STATUS_CD = 'done'
     , RESPONSE_JSON = :responseJson
     , UPD_DT = CURRENT_TIMESTAMP
 WHERE SCOPE_TP = :scopeType
   AND IDEMPOTENCY_KEY = :idempotencyKey;
