-- name: auth.userByUsername
SELECT USER_NO AS "userNo"
     , USER_ID AS "userId"
     , USER_PW AS "userPw"
     , USER_NM AS "userNm"
     , USER_EML AS "userEml"
     , ROLE_CD AS "roleCd"
     , AUTH_VERSION AS "authVersion"
  FROM T_USER
 WHERE USER_ID = :u;

-- name: auth.userAuthVersion
SELECT AUTH_VERSION AS "authVersion"
  FROM T_USER
 WHERE USER_ID = :userId;

-- name: auth.userForPasswordReset
SELECT USER_ID AS "userId"
     , USER_EML AS "userEml"
  FROM T_USER
 WHERE USER_ID = :email
 FOR UPDATE;

-- name: auth.userForPasswordResetById
SELECT USER_ID AS "userId"
  FROM T_USER
 WHERE USER_ID = :userId
 FOR UPDATE;

-- name: auth.userForPasswordChange
SELECT USER_ID AS "userId"
     , USER_PW AS "userPw"
  FROM T_USER
 WHERE USER_ID = :userId
 FOR UPDATE;

-- name: auth.insertUser
INSERT INTO T_USER
     ( USER_ID
     , USER_PW
     , USER_NM
     , USER_EML
     , ROLE_CD
     )
VALUES ( :userId
       , :userPw
       , :userNm
       , :userEml
       , :roleCd
       );

-- name: auth.supersedePasswordResetTokens
UPDATE T_PASSWORD_RESET_TOKEN
   SET USE_DT = :useDt
 WHERE USER_ID = :userId
   AND USE_DT IS NULL;

-- name: auth.insertPasswordResetToken
INSERT INTO T_PASSWORD_RESET_TOKEN
     ( TOKEN_HASH_ID
     , USER_ID
     , INSERT_DT
     , EXPIRE_DT
     )
VALUES ( :tokenHashId
       , :userId
       , :insertDt
       , :expireDt
       );

-- name: auth.consumePasswordResetToken
UPDATE T_PASSWORD_RESET_TOKEN
   SET USE_DT = :useDt
 WHERE TOKEN_HASH_ID = :tokenHashId
   AND USE_DT IS NULL
   AND EXPIRE_DT > :useDt
RETURNING USER_ID AS "userId";

-- name: auth.passwordResetTokenOwner
SELECT USER_ID AS "userId"
  FROM T_PASSWORD_RESET_TOKEN
 WHERE TOKEN_HASH_ID = :tokenHashId
   AND USE_DT IS NULL
   AND EXPIRE_DT > :nowDt;

-- name: auth.updatePasswordAndAuthVersion
UPDATE T_USER
   SET USER_PW = :userPw
     , AUTH_VERSION = AUTH_VERSION + 1
 WHERE USER_ID = :userId
RETURNING AUTH_VERSION AS "authVersion";

-- name: auth.updateUserSeed
UPDATE T_USER
   SET USER_PW = :userPw
     , USER_NM = :userNm
     , USER_EML = :userEml
     , ROLE_CD = :roleCd
 WHERE USER_ID = :userId;

-- name: auth.deleteExpiredTokenRevocations
DELETE FROM T_TOKEN_REVOCATION
 WHERE EXPIRE_DT <= :nowDt;

-- name: auth.claimRefresh
INSERT INTO T_TOKEN_REVOCATION
     ( TOKEN_JTI_ID
     , EXPIRE_DT
     )
VALUES ( :tokenJtiId
       , :expireDt
       )
ON CONFLICT (TOKEN_JTI_ID) DO NOTHING
RETURNING TOKEN_JTI_ID AS "tokenJtiId";

-- name: auth.revokeRefresh
INSERT INTO T_TOKEN_REVOCATION
     ( TOKEN_JTI_ID
     , EXPIRE_DT
     )
VALUES ( :tokenJtiId
       , :expireDt
       )
ON CONFLICT (TOKEN_JTI_ID) DO UPDATE
   SET EXPIRE_DT = GREATEST(T_TOKEN_REVOCATION.EXPIRE_DT, EXCLUDED.EXPIRE_DT);
