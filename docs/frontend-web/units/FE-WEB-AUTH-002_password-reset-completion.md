---
id: FE-WEB-AUTH-002
type: unit
domain: frontend-web
name: Password Reset Completion UX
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
  - frontend-web/app/forgot-password/**
  - frontend-web/app/reset-password/**
  - frontend-web/app/common/config/publicRoutes.js
  - frontend-web/app/api/bff/[...path]/route.js
  - frontend-web/__tests__/authViews.test.jsx
entrypoints:
  - /forgot-password
  - /reset-password#token=...
interfaces:
  - POST /api/v1/auth/passwordResetRequest
  - POST /api/v1/auth/passwordResetComplete
verification:
  - TC-RESET-001~004
links:
  - FE-WEB-AUTH
  - BE-AUTH-002
  - QA-WEB-BACKEND-SMOKE
---

# Password Reset Completion UX

## 1. 목적

메일 reset link에서 새 비밀번호를 안전하게 입력하고 성공 후 로그인으로 복귀하는 Web UX를 제공한다.

## 2. 사용자 시나리오 한 줄 요약

사용자가 메일 링크를 열어 새 비밀번호를 두 번 입력하고 성공 후 로그인 화면으로 돌아간다.

## 3. 현재 상태

`/forgot-password` canonical compatibility 요청과 `/reset-password` completion UI, fragment-first token 소비, legacy query 호환, history scrub, retry/recovery/focus/cookie-forwarding을 구현했다. 전체 Web test/lint/build, rule-gate, 독립 Check와 배포 Browser Prove는 PASS다. 2026-07-13 사용자 범위 결정으로 실제 외부 메일 송수신은 active baseline에서 제외하고 `TC-RESET-004`를 `SKIPPED_BY_USER_SCOPE_DECISION`으로 disposition해 scoped `prove_pass`다. `/forgot-password`는 성공 시 inline status와 5초 info toast로 `샘플 프로젝트에서는 실제 이메일을 전송하지 않습니다. 비밀번호 재설정 요청만 처리되었습니다.`를 명시해 발송 완료로 오인하지 않게 한다. 현재 배포 runtime은 재설정 메일을 보낼 수 없으므로 이메일 기반 self-service recovery는 사용할 수 없다.

## 4. 목표 상태

- `/forgot-password`는 canonical request API를 호출하되 실제 발송을 주장하지 않고, inline status와 info toast로 샘플 요청만 처리됐음을 알린다.
- 새 링크 `/reset-password#token=...`는 fragment token을 최초 mount 시 메모리에 보관한 뒤 `history.replaceState`로 주소창/hash/history state에서 즉시 제거한다. 기존 `/reset-password?token=...`는 호환 입력으로만 수용하고 같은 방식으로 scrub한다.
- 두 `autocomplete="new-password"` 입력은 최소 8자와 일치 여부를 검증한다.
- 완료 요청은 authless canonical complete API로 전송하고 성공 시 로그인 링크만 제공한다.
- invalid/expired/used token은 같은 안전한 복구 안내를 표시한다.
- route metadata는 noindex/no-follow/no-referrer이며 제3자 리소스를 추가하지 않는다.

## 5. 포함 범위

새 route/page/view/lang/initData, forgot-password canonical path/copy, public route 등록, BFF public reset refresh 제외, focused Vitest와 Playwright.

## 6. 제외 범위

`frontend-app/**`, 자동 로그인, SNS/OAuth, 새로운 디자인 시스템, 운영 메일 provider 설정.

## 7. 필수 규칙 문서

`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로

`frontend-web/app/forgot-password/**`, `frontend-web/app/reset-password/**`, public routes, BFF route, auth view tests.

## 9. 우선 검토할 기존 자산

signup/forgot-password 카드, shared Input/Button, authless apiJSON, public route matcher, BFF refresh exclusions.

## 10. 인터페이스

- `/forgot-password`
- `/reset-password#token=...` (새 생성 링크)
- `/reset-password?token=...` (legacy 호환 입력)
- `POST /api/v1/auth/passwordResetRequest` (canonical Backend request compatibility alias)
- `POST /api/v1/auth/passwordResetComplete` (canonical Backend completion compatibility alias)

## 11. 데이터 / 상태 규칙

Token은 fragment를 우선으로, legacy query를 fallback으로 client memory에만 잠시 유지하고 query/hash/history state에서 즉시 제거한다. local/session storage, UI, console에 기록하지 않는다. password는 제출에 필요한 동안만 form state에 존재한다.

## 12. 완료 기준

- AC-01: token 없음, 짧은 비밀번호, 비밀번호 불일치가 접근 가능한 오류와 첫 오류 focus로 처리된다.
- AC-02: 유효 token 제출은 `{token,newPassword}`만 보내며 loading 중 중복 제출을 막는다.
- AC-03: 성공 상태는 비밀번호 입력을 숨기고 로그인 링크를 제공하며 자동 인증하지 않는다.
- AC-04: invalid/expired/used token은 account/token 세부를 드러내지 않는 동일 오류와 재요청 링크를 제공한다.
- AC-05: fragment 또는 legacy query token은 화면 초기화 직후 주소와 history state에서 제거되고 console/UI/응답에 노출되지 않는다. 새 fragment 링크의 token은 HTTP request target/access log에 포함되지 않는다.
- AC-06: desktop/mobile에서 기존 auth 카드 패턴, label/autocomplete/aria-live/focus 계약을 유지한다.

## 13. 검증

Go-Check focused 3 files/20 tests와 full 55 files/421 tests를 통과했다. fragment 강화 후 focused auth view 11 passed, full 55 files/422 tests, lint, Next 16.2.7 build(`/reset-password` 포함), changed rule-gate 2 product files 0/0/0, diff-check, independent GPT Check P0/P1/P2 none을 통과했다. 배포 Playwright(390x844)에서 fragment URL이 즉시 `/reset-password`로 scrub되고 `hash` empty/`historyHasToken=false`, 완료 성공, 대시보드 재보호, old password 401, new password dashboard 진입, 재사용 token 400을 확인했다. 샘플 안내 후속은 focused 14, full 55 files/422 tests, lint, build, changed gate 0/0/0, 최종 Check P0/P1/P2 none을 통과했고 commit `cf96852` push와 Web 재배포 후 inline status+info toast, console error/warning 0/0을 공개 화면에서 확인했다. Screenshot은 `output/prove/20260713-forgot-password-sample-toast.png`다.

## 14. 리뷰 중점

Token history scrub, accessible validation/focus, duplicate submit 차단, safe invalid/expired copy, noindex/no-referrer, auth card responsive parity.

## 15. 예외 / 에러 / 엣지 케이스

Token fragment/query 누락, malformed token, fragment와 query가 함께 있을 때 fragment 우선, legacy query 호환, 새로고침 후 scrubbed URL, 짧은/불일치 password, API 400/422/5xx, 이미 로그인된 브라우저 cookie clear.

## 16. 실행 계약

초기 Go 범위는 Web product/test 구현과 local safe validation까지였다. 2026-07-13 추가 승인으로 DB mutation Browser Prove, deploy와 VCS를 수행했다. 같은 날 사용자 결정으로 실 외부 메일 provider 설정과 delivery는 active baseline에서 제외했다. provider를 나중에 구성하면 이 unit과 `TC-RESET-004`를 다시 연다.

## 17. 결정 로그

2026-07-13: 별도 디자인 소스가 없어 현재 signup/forgot-password 카드와 공통 Input/Button 패턴을 fallback basis로 사용한다.
2026-07-13: Go-Check source implementation은 PASS했다.
2026-07-13: 새 메일 링크를 `/reset-password#token=...`로 변경해 최초 HTTP request/access-log에 token이 들어가지 않게 했다. legacy query는 호환 입력으로만 유지한다.
2026-07-13: deployed mobile Browser/infra Prove와 nginx 검증에서 fragment/history scrub, session invalidation, old/new login, token 재사용 차단, `query_token_requests=0`을 확인했다.
2026-07-13: outbound mail infrastructure가 없는 현재 제품에서 실제 비밀번호 재설정 메일 송수신을 스킵한다는 사용자 범위 결정을 반영했다. RS-008 Prove는 PASS 3 / SKIPPED 1 / BLOCKED 0 / FAIL 0 / NOT_RUN 0의 scoped `prove_pass`다. 실제 메일 발송과 이메일 기반 self-service recovery는 제공하지 않는다.
2026-07-13: forgot-password 성공 문구를 샘플 전용 inline status와 info toast로 바꿔 실제 메일이 발송됐다는 오인을 제거했다. commit `cf96852` 배포와 공개 Playwright에서 exact copy 및 console 0/0을 확인했다.

## 18. 관련 문서

`FE-WEB-AUTH`, `BE-AUTH-002`, `QA-WEB-BACKEND-SMOKE`, `REBASELINE-20260713_password-reset-completion`, `output/prove/20260713-password-reset-completion.md`.
