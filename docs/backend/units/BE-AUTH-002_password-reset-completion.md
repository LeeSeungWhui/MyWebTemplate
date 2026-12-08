---
id: BE-AUTH-002
type: unit
domain: backend
name: Password Reset Completion API
spec_status: set
build_status: complete
verification_status: prove_pass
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
  - backend/lib/Auth.py
  - backend/lib/PasswordResetMail.py
  - backend/query/auth.sql
  - backend/alembic/versions/0001_v2_initial.py
  - backend/config.example.ini
  - backend/tests/test_auth.py
  - backend/tests/test_auth_core.py
entrypoints:
  - /api/v1/auth/password-reset/request
  - /api/v1/auth/password-reset/complete
interfaces:
  - POST /api/v1/auth/password-reset/request
  - POST /api/v1/auth/password-reset/complete
  - POST /api/v1/auth/passwordResetComplete
verification:
  - TC-RESET-001~004
links:
  - BE-AUTH
  - FE-WEB-AUTH-002
  - QA-WEB-BACKEND-SMOKE
---

# Password Reset Completion API

## 1. 목적

비밀번호 재설정 요청을 실제 만료·일회용 토큰, 메일 링크, 새 비밀번호 반영, 기존 세션 무효화까지 완성한다.

## 2. 사용자 시나리오 한 줄 요약

사용자가 가입 이메일로 받은 링크를 열어 새 비밀번호를 설정하면 링크 재사용과 기존 access/refresh 세션이 모두 차단된다.

## 3. 현재 상태

소스 구현, OpenAPI, PostgreSQL migration 적용, DB-approved integration, public deploy, Browser Prove와 access-log 검증을 통과했다. 2026-07-13 사용자 범위 결정으로 실제 외부 메일 송수신은 현재 제품 baseline에서 제외했고 `TC-RESET-004`를 `SKIPPED_BY_USER_SCOPE_DECISION`으로 disposition했다. 따라서 unit은 scoped `prove_pass`다. 현재 배포 runtime에는 outbound provider가 없어 비밀번호 재설정 메일을 보낼 수 없으며, 이메일 기반 self-service password recovery는 사용할 수 없다.

## 4. 목표 상태

- 요청 canonical API는 `/api/v1/auth/password-reset/request`이며 기존 두 호환 alias는 유지한다.
- 완료 canonical API는 `/api/v1/auth/password-reset/complete` 하나만 추가한다.
- 256-bit 이상 opaque token의 SHA-256 해시만 DB에 저장하고 원문은 생성된 메일 링크의 URL fragment에만 사용한다.
- reset token 기본 TTL은 30분이며 최신 토큰만 유효하고 성공 시 원자적으로 1회 소비된다.
- 비밀번호는 기존 PBKDF2 규격과 최소 8자 정책을 사용한다.
- 성공 시 `AUTH_VERSION`을 증가시켜 기존 access/refresh를 모두 거부하고 자동 로그인하지 않는다.

## 5. 포함 범위

전용 PostgreSQL migration, request/complete service와 query, SMTP-ready 주입형 sender, generic response, 쿠키 제거, token/session 보안 테스트.

## 6. 제외 범위

`frontend-app/**`, OAuth/SNS, 실제 운영 SMTP/provider 비밀값 주입과 실제 외부 메일 전달.

## 7. 필수 규칙 문서

`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로

`backend/router/AuthRouter.py`, `backend/service/AuthService.py`, `backend/lib/Auth.py`, `backend/lib/PasswordResetMail.py`, `backend/query/auth.sql`, migration과 auth tests.

## 9. 우선 검토할 기존 자산

`BE-AUTH-001`, 현재 password-reset request aliases, `T_TOKEN` refresh state pattern, PBKDF2 helper, auth router/core tests.

## 10. 인터페이스

- `POST /api/v1/auth/password-reset/request`: generic request acceptance.
- `POST /api/v1/auth/password-reset/complete`: `{token,newPassword}` completion.
- `POST /api/v1/auth/passwordResetComplete`: Web compatibility alias for the same completion contract.

## 11. 데이터 / 상태 규칙

- `T_PASSWORD_RESET_TOKEN`: `TOKEN_HASH`, `USER_ID`, `CREATED_AT_MS`, `EXPIRES_AT_MS`, `USED_AT_MS`.
- `T_USER.AUTH_VERSION BIGINT NOT NULL DEFAULT 0`.
- request는 존재/미존재 계정에 동일 200 body를 반환한다. 메일 실패도 공개 응답에 계정별 차이를 만들지 않는다.
- complete의 없는/만료/사용/대체 token은 모두 `400 AUTH_400_RESET_INVALID_OR_EXPIRED`로 수렴한다.
- malformed token/body 또는 최소 8자 미달은 422다.
- token 원문은 API 응답, DB, 일반 로그, audit meta에 남기지 않는다.
- 새 메일 링크는 `/reset-password#token=...` 형태로 생성해 token이 HTTP request target과 nginx access log에 들어가지 않게 한다. 기존 `/reset-password?token=...` 링크는 Web 호환 입력으로만 유지한다.
- 메일 링크 origin은 단일 명시 설정만 사용한다. 다중 `frontendHost`나 요청 Host로 추론하지 않는다.
- password reset이 운영에서 활성화되면 SMTP host/from/public origin 누락은 기동 설정 오류다.
- 운영 SMTP는 STARTTLS 또는 SMTPS 중 하나가 필수이며 평문 SMTP 설정은 기동 단계에서 거부한다.
- 완료 트랜잭션은 기본 `READ COMMITTED`에서 `T_USER` row를 먼저 잠근 뒤 conditional token consume을 수행해 request/complete 잠금 순서를 통일한다.

## 12. 완료 기준

- AC-01: 존재/미존재 이메일 요청의 status/body가 같고 token/account 존재를 노출하지 않는다.
- AC-02: 저장된 token은 해시뿐이며 30분 만료, 최신 token 우선, 재사용 불가가 증명된다.
- AC-03: 완료는 한 트랜잭션에서 conditional consume, password hash 변경, `AUTH_VERSION` 증가를 수행한다.
- AC-04: reset 전 access/refresh는 거부되고 새 비밀번호 로그인은 성공하며 다른 사용자의 세션은 영향받지 않는다.
- AC-05: 성공 응답은 auth cookies를 제거하고 자동 로그인/token JSON을 제공하지 않는다.
- AC-06: SMTP sender는 주입 가능하고 운영 필수 설정 검증 및 발송 실패의 generic 공개 응답을 테스트한다.

## 13. 검증

Go-Check는 focused auth 100 passed/49 PostgreSQL integration skipped, safe backend 288 passed/106 skipped, changed/all rule-gate 0/0/0, py_compile/diff-check PASS, independent Check R3 findings none다. 이후 main PostgreSQL migration을 transaction으로 적용해 `AUTH_VERSION`, reset table, 두 index를 확인했고, DB-approved isolated `_test` full suite 394 passed, fragment-focused backend 10 passed/71 deselected, safe backend 288 passed/106 skipped를 통과했다. 배포 Browser Prove에서 완료 200/재사용 400, 기존 세션·비밀번호 거부, 새 비밀번호 로그인 성공, DB `auth_version=1`, nginx `query_token_requests=0`, fixture cleanup users/tokens 0을 확인했다. API journal의 `TOKEN_HASH='***'` masking과 delivery `disabled`도 확인했다. Prove는 PASS 3 / SKIPPED 1 / BLOCKED 0 / FAIL 0 / NOT_RUN 0이며 실 외부 메일은 전송·수신하지 않았다.

## 14. 리뷰 중점

원문 token 비저장/비로깅, conditional consume 경쟁, auth version access/refresh 양쪽 검증, generic request timing/body, SMTP 설정 fail-close, 쿠키 제거.

## 15. 예외 / 에러 / 엣지 케이스

없는 계정, SMTP 실패, 만료·사용·대체 token, 동시 double-submit, DB 미준비, legacy JWT auth version 0, reset 직전 발급 세션.

## 16. 실행 계약

초기 Go 범위는 Backend 구현과 focused/safe tests까지였다. 2026-07-13 추가 승인을 받아 migration, DB-approved integration, browser, deploy, VCS를 수행했다. 같은 날 사용자 결정으로 실 SMTP/provider 비밀값 주입과 실제 외부 메일 송수신은 active baseline에서 제외했다. SMTP adapter는 disabled optional adapter로 보존하며, provider를 구성하려면 이 unit과 `TC-RESET-004`를 다시 연다.

## 17. 결정 로그

2026-07-13: 사용자 승인으로 `RS-008` Web+Backend password-reset completion을 시작한다. 초기 query-link 계약은 Web이 즉시 history에서 제거하고 no-referrer/noindex를 적용하는 방식이었다. token TTL은 30분, password 최소 길이는 기존 8자를 유지한다.
2026-07-13: Go-Check source implementation과 safe validation은 PASS했다.
2026-07-13: 생성 링크를 `/reset-password#token=...` fragment 계약으로 강화했다. Web은 fragment를 우선 소비하고 legacy query를 호환 입력으로 수용한 뒤 query/hash/history state를 모두 scrub한다.
2026-07-13: migration, DB-approved tests, public deploy, Browser/session/mobile/log Prove, 두 한국어 커밋 `fee3dba`, `b4bf946`의 origin/main push를 완료했다.
2026-07-13: 사용자가 outbound mail infrastructure가 없는 현재 제품에서 실제 비밀번호 재설정 메일 송수신을 스킵하기로 결정했다. `TC-RESET-001~003` PASS, `TC-RESET-004` `SKIPPED_BY_USER_SCOPE_DECISION`, BLOCKED 0으로 scoped `prove_pass` 처리한다. 실제 메일 발송과 이메일 기반 self-service recovery는 provider 구성 후 unit을 재개할 때까지 제공하지 않는다.

## 18. 관련 문서

`BE-AUTH`, `FE-WEB-AUTH-002`, `QA-WEB-BACKEND-SMOKE`, `REBASELINE-20260713_password-reset-completion`, `output/prove/20260713-password-reset-completion.md`.
