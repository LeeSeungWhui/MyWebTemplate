---
id: BE-AUTH-003
type: unit
domain: backend
name: Authenticated Password Change API
spec_status: set
build_status: complete
verification_status: passed
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-13
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/router/AuthRouter.py
  - backend/service/AuthService.py
  - backend/query/auth.sql
  - backend/lib/OpenAPI.py
entrypoints:
  - /api/v1/auth/password-change
interfaces:
  - POST /api/v1/auth/password-change
verification:
  - TC-PWCHANGE-001~004
links:
  - BE-AUTH
  - FE-WEB-AUTH-003
  - QA-WEB-BACKEND-SMOKE
---

# Authenticated Password Change API

## 1. 목적

인증된 사용자가 현재 비밀번호를 증명하고 새 비밀번호로 변경하면 해당 사용자에게 발급된 기존 세션과 미사용 reset token만 안전하게 무효화하는 canonical Backend API를 제공한다.

## 2. 사용자 시나리오 한 줄 요약

로그인 사용자가 현재 비밀번호와 새 비밀번호를 제출하면 한 트랜잭션에서 비밀번호와 인증 버전이 갱신되고, 로그아웃된 상태에서 새 비밀번호로 다시 로그인한다.

## 3. 현재 상태

인증된 password-change endpoint와 전용 transaction, row-lock query, OpenAPI 계약이 구현됐다. release preflight의 동시 추측/CPU P1도 원자적 multi-key reservation rate-limit으로 닫혔다. focused core/router 108개, safe-default 303개 PASS / 109개 SKIP, 승인된 PostgreSQL suite 412개가 PASS했다. 격리 Playwright/API 증거와 합산한 `TC-PWCHANGE-001~004` 제품 Prove와 최종 독립 리뷰도 PASS했다.

## 4. 목표 상태

- canonical `POST /api/v1/auth/password-change`만 추가하고 인증된 현재 사용자 identity를 서버가 결정한다.
- 현재 `verifyPassword`와 `hashPasswordPbkdf2`를 재사용한다.
- PBKDF2 진입 전 `auth.password_change` user+IP 키를 process-local limiter에서 원자적으로 예약하고, 현재 비밀번호 불일치만 실패 hit로 유지한다.
- 한 DB transaction에서 사용자 row lock, 현재 비밀번호 검증, 새 hash와 `AUTH_VERSION` 증가, 해당 사용자의 미사용 reset token supersession을 수행한다.
- 성공은 표준 success envelope의 `result.changed: true`를 반환하고 Web access/refresh cookies를 제거하며 token을 반환하지 않는다.
- `AUTH_VERSION` 증가로 변경 전 access/refresh를 거부하되 다른 사용자의 session은 영향받지 않는다.
- schema, migration, mail/provider, dependency를 추가하지 않는다.

## 5. 포함 범위

AuthRouter canonical route, 인증·Origin·JSON gate, AuthService validation과 atomic transaction, auth query 재사용/추가, cookie clear, reset token supersession, OpenAPI schema/path 계약, focused Backend tests.

## 6. 제외 범위

`frontend-app/**`, SMTP/outbound provider, 비밀번호 찾기·메일 링크 변경, 신규 table/column/index와 migration, dependency 추가, 관리자에 의한 타 사용자 비밀번호 변경, password history/rotation 정책.

## 7. 필수 규칙 문서

`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로

`backend/router/AuthRouter.py`, `backend/service/AuthService.py`, `backend/query/auth.sql`, `backend/lib/OpenAPI.py`와 직접 관련 auth/OpenAPI focused tests.

## 9. 우선 검토할 기존 자산

`getCurrentUser`, Web cookie Origin/JSON enforcement, `clearAuthCookies`, `verifyPassword`, `hashPasswordPbkdf2`, `auth.updatePasswordAndAuthVersion`, `auth.supersedePasswordResetTokens`, reset completion transaction과 auth-version 검증.

## 10. 인터페이스

- `POST /api/v1/auth/password-change`
  - authentication: 현재 Web auth identity 필수
  - request media type: `application/json`
  - request JSON: `{currentPassword,newPassword}`; 추가 field 불허
  - success `200`: 표준 success envelope의 `result.changed: true`; access/refresh cookies 제거; token field 없음
  - current password mismatch `400`: `AUTH_400_CURRENT_PASSWORD_INVALID`
  - malformed JSON, field type 오류, `newPassword` 8자 미만 또는 현재 비밀번호와 동일한 `newPassword` `422`
  - 인증 없음/만료 `401`, 허용되지 않은 Origin/Referer `403`
  - current-password 실패 한도 또는 동시 in-flight 한도 초과 `429`: `AUTH_429_RATE_LIMIT`, `Retry-After`, `Cache-Control: no-store`
  - DB unavailable `503`: `AUTH_503_DB_NOT_READY`

## 11. 데이터 / 상태 규칙

- 현재 사용자 identity는 request body가 아니라 검증된 auth principal에서 가져온다.
- 사용자 row를 `FOR UPDATE`로 잠근 뒤 저장 hash에 현재 비밀번호를 검증한다.
- `newPassword`는 현재 비밀번호와 달라야 하며 동일하면 transaction 시작 전에 `422`로 거부한다.
- 성공 transaction은 같은 사용자의 `USER_PW`를 새 PBKDF2 hash로 변경하고 `AUTH_VERSION = AUTH_VERSION + 1`을 수행한 다음, 같은 사용자의 `T_PASSWORD_RESET_TOKEN` 중 `USED_AT_MS IS NULL`인 row를 supersede한다.
- 현재 비밀번호 mismatch나 transaction 실패 시 password, `AUTH_VERSION`, reset token 상태를 모두 변경하지 않는다.
- rate-limit 예약은 IP/사용자 키를 all-or-none으로 확보한다. mismatch는 window 내 실패로 유지하고 성공·`422`·`503`·내부 오류·예외는 exact handle을 해제한다.
- 평문 current/new password는 DB, 일반 로그, audit meta, response에 남기지 않는다.
- 기존 schema와 migration을 그대로 사용하며 다른 사용자의 user/session/reset-token row를 수정하지 않는다.

## 12. 완료 기준

- AC-01 `[TC-PWCHANGE-004]`: 인증 없음/만료, 허용되지 않은 Origin/Referer, non-JSON 요청은 service mutation 전에 각각 기존 auth boundary의 `401/403/422` 계약으로 거부된다.
- AC-02 `[TC-PWCHANGE-004]`: 누락·비문자 field, 추가 field, malformed JSON, 8자 미만 또는 현재 비밀번호와 동일한 `newPassword`는 `422`이며 DB mutation을 수행하지 않는다.
- AC-03 `[TC-PWCHANGE-002]`: 현재 hash와 불일치하면 `400 AUTH_400_CURRENT_PASSWORD_INVALID`를 반환하고 password, `AUTH_VERSION`, reset token 상태를 그대로 유지한다.
- AC-04 `[TC-PWCHANGE-003]`: 유효 요청은 한 transaction에서 사용자 row lock, 새 password hash 저장, `AUTH_VERSION` 증가, 미사용 reset token supersession을 모두 완료하거나 모두 rollback한다.
- AC-05 `[TC-PWCHANGE-003]`: 성공은 표준 success envelope의 `result.changed: true`와 access/refresh cookie 만료만 반환하고 token은 반환하지 않으며, 변경 전 access/refresh와 이전 비밀번호는 거부되고 새 비밀번호 로그인은 성공한다.
- AC-06 `[TC-PWCHANGE-003]`: 변경 대상 사용자의 `AUTH_VERSION`과 reset token만 바뀌며 별도 두 번째 사용자의 password, session, `AUTH_VERSION`, reset token은 영향받지 않는다.
- AC-07 `[TC-PWCHANGE-004]`: PBKDF2 전 user+IP multi-key 예약은 동시 요청에도 원자적이며, limit 초과 요청은 service 진입 전 표준 `429`로 차단되고 mismatch 외 결과는 예약을 해제한다.

## 13. 검증

Go-Check auth router/service/query focused tests로 `TC-PWCHANGE-001~004`와 AC-01~07의 safe smoke를 검증했고 독립 Check도 PASS했다. OpenAPI contract test는 canonical path 하나, Bearer/Web auth security, JSON body exact fields, `400/401/403/422/429/503`, cookie expiration, no-token 응답을 확인했다. release preflight 보강은 `RLock` 아래 all-or-none user+IP reservation, exact keep/release, partial mutation 없음, idempotent finalize와 limit=1 실제 two-thread 경쟁에서 1 accept/1 reject를 증명했다. Prove의 PostgreSQL E2E는 wrong-current 무변경, PBKDF2 hash 변경, `AUTH_VERSION +1`, reset token supersession, old credential 거부, 새 비밀번호 로그인, control 사용자 무영향과 exact cleanup을 증명했다. 격리 Playwright/API 증거와 합산한 `TC-PWCHANGE-001~004` aggregate는 PASS다.

## 14. 리뷰 중점

auth principal 기반 user 선택, Origin/JSON gate 순서, PBKDF2 전 atomic user+IP reservation, mismatch-only keep와 모든 다른 결과 release, row lock/transaction atomicity, `AUTH_VERSION` 증가, reset token supersession, cookie clear, no token/password leakage, 사용자 간 격리, OpenAPI 정합성.

## 15. 예외 / 에러 / 엣지 케이스

인증 누락·만료, hostile Origin/Referer, non-JSON·malformed JSON, 누락/추가 field, 짧거나 현재 비밀번호와 동일한 새 비밀번호, 잘못된 현재 비밀번호, 동시 brute-force/in-flight 한도와 `429`, concurrent double-submit, DB 미준비·transaction rollback, 이미 발급된 reset token, 변경 직전 발급 세션, legacy bcrypt 현재 hash, cookie가 일부만 존재하는 요청.

## 16. 실행 계약

Go 범위는 Backend product/test/OpenAPI 구현과 safe local validation이다. 이번 Prove에서는 사용자가 승인한 격리 PostgreSQL mutation/readback과 local Playwright Browser/API만 실행했다. deploy, remote/server 작업과 VCS mutation은 실행하지 않았다. schema/migration/provider/dependency 및 App 변경은 허용하지 않는다.

## 17. 결정 로그

2026-07-13: canonical route를 `POST /api/v1/auth/password-change`, request를 `{currentPassword,newPassword}`, success를 표준 envelope의 `result.changed: true`로 고정한다.
2026-07-13: 기존 verify/hash, `AUTH_VERSION`, reset token table/query를 재사용하고 schema/migration/provider/dependency를 추가하지 않는다.
2026-07-13: 성공 시 변경 대상 사용자의 기존 session과 미사용 reset token만 무효화하며 auth cookies를 제거한다. 다른 사용자는 영향받지 않고 token 응답이나 자동 로그인은 제공하지 않는다.
2026-07-13: 이전 비밀번호 거부 AC를 보존하기 위해 현재 비밀번호와 동일한 새 비밀번호는 transaction 전에 `422`로 거부한다.
2026-07-13: UUID target/control 기반 PostgreSQL E2E로 atomic mutation, 이전 credential/reset-token 폐기, 다른 사용자 비영향 및 exact cleanup을 확인해 DB Prove를 PASS 처리한다.
2026-07-13: PostgreSQL, 격리 Playwright/API, focused automated evidence를 합산해 `TC-PWCHANGE-001~004` 제품 Prove를 PASS 처리한다. 당시 historical visual-control backend 0개는 별도 도구 환경 blocker였다.
2026-07-13: release preflight의 무제한 current-password/PBKDF2 P1은 `auth.password_change` user+IP atomic reservation으로 해결한다. mismatch만 실패 hit로 유지하고 나머지 결과와 예외는 exact handle을 해제하며 OpenAPI에 `429`를 명시한다.

## 18. 관련 문서

`BE-AUTH`, `FE-WEB-AUTH-003`, `QA-WEB-BACKEND-SMOKE`.
