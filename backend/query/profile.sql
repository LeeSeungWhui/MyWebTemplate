-- name: profile.me
SELECT USER_ID AS "userId"
     , USER_NM AS "userNm"
     , EMAIL_TXT AS "emailTxt"
     , ROLE_CD AS "roleCd"
     , EMAIL_NOTIFY_YN AS "emailNotifyYn"
     , SMS_NOTIFY_YN AS "smsNotifyYn"
     , PUSH_NOTIFY_YN AS "pushNotifyYn"
  FROM T_USER
 WHERE USER_ID = :userId;

-- name: profile.updateMe
UPDATE T_USER
   SET USER_NM = COALESCE(:userNm, USER_NM)
     , EMAIL_NOTIFY_YN = COALESCE(:emailNotifyYn, EMAIL_NOTIFY_YN)
     , SMS_NOTIFY_YN = COALESCE(:smsNotifyYn, SMS_NOTIFY_YN)
     , PUSH_NOTIFY_YN = COALESCE(:pushNotifyYn, PUSH_NOTIFY_YN)
     , UPDATE_DT = CURRENT_TIMESTAMP
 WHERE USER_ID = :userId
RETURNING USER_ID AS "userId"
        , USER_NM AS "userNm"
        , EMAIL_TXT AS "emailTxt"
        , ROLE_CD AS "roleCd"
        , EMAIL_NOTIFY_YN AS "emailNotifyYn"
        , SMS_NOTIFY_YN AS "smsNotifyYn"
        , PUSH_NOTIFY_YN AS "pushNotifyYn";
