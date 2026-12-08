---
id: BE-AUTH-001
type: unit
domain: backend
name: Auth Session API
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-11
last_verified_at: 2026-06-04
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/lib/Auth.py
  - backend/server.py
  - backend/router/AuthRouter.py
  - backend/service/AuthService.py
  - backend/lib/RateLimit.py
  - backend/lib/RequestPayloadValidator.py
  - backend/query/auth.sql
  - backend/config.example.ini
  - backend/tests/test_auth_core.py
  - backend/tests/test_auth_router_hardening.py
  - backend/tests/test_auth.py
entrypoints:
  - /api/v1/auth/login
  - /api/v1/auth/signup
  - /api/v1/auth/refresh
  - /api/v1/auth/logout
  - /api/v1/auth/me
interfaces:
  - POST /api/v1/auth/login
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/refresh
  - POST /api/v1/auth/logout
  - GET /api/v1/auth/me
  - POST /api/v1/auth/password-reset/request
  - POST /api/v1/auth/passwordReset/request
  - POST /api/v1/auth/passwordResetRequest
  - POST /api/v1/auth/app/login
  - POST /api/v1/auth/app/refresh
  - POST /api/v1/auth/app/logout
verification:
  - TC-BEAUTH-001~004
links:
  - BE-AUTH
  - FE-WEB-AUTH
  - QA-WEB-BACKEND-SMOKE
---

# Auth Session API

## 1. 목적
Web 인증 흐름을 위한 Backend auth/session API 계약을 고정한다.

## 2. 사용자 시나리오 한 줄 요약
사용자가 로그인/회원가입하고 Web BFF가 세션 쿠키를 안전하게 다룬다.

## 3. 현재 상태
Auth router/service/query가 존재한다. 2026-07-11 backend Auth core proof는 historical로 보존된다. 별도 AuthRouter follow-up의 구현, final focused/safe, rule-gate, Check findings-none, `TC-BEAUTH-001~004`, adapter/doc/QA sync까지 통과해 `prove_pass`로 닫혔다.

## 4. 목표 상태
로그인/회원가입/refresh/logout이 표준 응답, 쿠키, 보안 경계를 만족하고, 인증 비활성화·약한 secret·JWT claim·만료 설정·실패 로그가 fail-closed 계약을 지킨다.

## 5. 포함 범위
login, signup, refresh/logout, me, password-reset request, app token auth, 401/409/422/503 에러. 현재 backend-only AuthRouter follow-up은 production cookie Secure 강제, namespaced signup throttle, logout 503 cookie clear, Origin regex fullmatch, normalized login throttle key, JSON media/origin policy, signup public-code allowlist, password-reset alias 보존을 포함한다.

## 6. 제외 범위
SNS/OAuth, production cookie 실측.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로
`backend/router/AuthRouter.py`, `backend/service/AuthService.py`, `backend/query/auth.sql`.

## 9. 우선 검토할 기존 자산
`docs_old/backend/units/BE-AUTH-*.md`, auth pytest.

## 10. 인터페이스
- Web cookie/BFF: `POST /api/v1/auth/login`, `POST /api/v1/auth/signup`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/password-reset/request`
- Password reset canonical route: `POST /api/v1/auth/password-reset/request`.
- Password reset compatibility aliases: `POST /api/v1/auth/passwordReset/request` and `POST /api/v1/auth/passwordResetRequest`; this follow-up preserves and documents both aliases.
- App bearer token: `POST /api/v1/auth/app/login`, `POST /api/v1/auth/app/refresh`, `POST /api/v1/auth/app/logout`

## 11. 데이터 / 상태 규칙
비밀번호 평문 저장 금지, `authenticateUser` 결과에 `userPw`/`passwordHash` 미포함, 로그 PII 마스킹, Web token JSON 노출 금지. refresh grace는 앱 lifespan이 소유하는 `RefreshGraceCache`(`app.state.refreshGraceCache`, 단일 워커, 기본 10초/최대 5,000개, 종료 시 `clear()`; `BE-AUTH-004`에서 Redis 이관 예정)에서 token payload 재응답을 제공하고, DB `T_TOKEN` grace row는 jti/expiry 메타만 저장(`tokenPayloadJson` null)한다. `token_enable=false`와 `ALLOW_WEAK_AUTH_SECRET`은 TEST/CI에서만 허용한다. Access/refresh JWT는 `exp`/`iat`/`jti`/`sub`/`typ` 필수 claim과 subject/jti 비어있지 않음, 미래 `iat` 허용 범위를 검증한다. 만료 설정은 양수·분 단위 정렬·상한을 만족해야 하며, 정상적인 invalid-token 요청은 토큰을 노출하거나 ERROR 로그를 증폭하지 않고 401로 수렴한다. 현재 follow-up은 PROD/PRODUCTION cookie Secure, login/signup throttle key 정규화·namespace, Web JSON media/origin boundary, signup public error-code allowlist, logout 503 cookie clear를 추가 계약으로 둔다.

## 12. 완료 기준
완료 판정은 `TC-BEAUTH-001~004`와 `TC-AUTH-001~004`가 실행 매트릭스에서 PASS 또는 BLOCKED/FAIL로 명확히 판정될 때만 가능하다.

## 13. 검증
Historical Auth core proof는 별도로 보존한다. 현재 AuthRouter follow-up은 non-integration focused 8 passed/0.37s, final safe full 226 passed/102 skipped/2.97s, DB-approved 327 passed/86.41s, changed/all rule-gate 0/0/0, final Check findings none, `TC-BEAUTH-001~004` PASS다. DB-approved suite는 final bounded P2 tail 전 실행됐고 final focused/safe가 그 tail을 커버한다. Adapter completion validation과 PST doc sync는 error 0/warning 0, QA-case sync는 8 units/51 test cases/error 0/warning 0으로 PASS했다.

## 14. 리뷰 중점
쿠키 속성, Bearer 전환, rate/error handling, DB fixture.

## 15. 예외 / 에러 / 엣지 케이스
중복 이메일, 잘못된 비밀번호, 만료 refresh, DB 미준비.

## 16. 실행 계약
2026-07-11 AuthRouter follow-up은 `BE-AUTH-001` 단독 backend queue로 Go-Check한다. FE-WEB-AUTH와 browser Prove는 이 follow-up에 의해 자동 활성화되지 않는다.

## 17. 결정 로그
2026-06-04: App token auth는 deferred.
2026-06-22: App token routes are active; refresh grace DB rows store expiry metadata only (no token payload persistence).
2026-07-11: `RS-003` backend Auth core hardening의 exact five-item 구현, 검증, 독립 Check, adapter/document/QA sync를 통과해 `prove_pass`로 닫았다. 증거는 `output/go-check/20260711-auth-core-hardening.md`에 기록했다. deploy/server/production/VCS mutation은 수행하지 않았고, 독립 Check의 direct-`onStartup` negative-test gap은 비차단 후속 보강점으로 유지한다.
2026-07-11: 사용자 `ㄱㄱㄱ` 승인으로 `RS-003`을 exact eight-item AuthRouter follow-up으로 다시 열었다. source HEAD `34ca71bbc9e404359f1d34172f5ace352e2ed1a9`, fingerprint `b5f78471148d8dbfa503c54e88888c85f89124a21d2dc847e1cebc7997412ffe`, clean worktree 기준 `ready_for_go_check`이며 실행은 `NOT_RUN`이다. `/passwordResetRequest`는 삭제하지 않고 canonical 및 two-segment alias와 함께 보존·문서화한다. commit/deploy/server/DB/browser 권한은 없다.
2026-07-11: AuthRouter recovery implementation과 두 Check refinement(password-reset error-code sanitization, origin-policy 403의 Bearer challenge 제거)를 반영하고 final review findings none을 확인했다. Adapter/document/QA sync까지 통과했으며 evidence는 `output/go-check/20260711-auth-router-hardening.md`, fingerprint는 `a970602c1f733c6783c28c323c6dd88c23b8a505666cfb4cd59087c3019ec6ff`; 최종 상태는 `prove_pass`다.

## 18. 관련 문서
`BE-AUTH`, `FE-WEB-AUTH`, `QA-WEB-BACKEND-SMOKE`.
