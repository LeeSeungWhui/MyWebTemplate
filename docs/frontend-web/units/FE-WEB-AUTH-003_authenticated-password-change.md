---
id: FE-WEB-AUTH-003
type: unit
domain: frontend-web
name: Authenticated Password Change UX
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
  - frontend-web/app/dashboard/settings/initData.jsx
  - frontend-web/app/dashboard/settings/view.jsx
  - frontend-web/app/dashboard/settings/lang.ko.js
entrypoints:
  - /dashboard/settings
interfaces:
  - POST /api/v1/auth/password-change
verification:
  - TC-PWCHANGE-001~004
links:
  - FE-WEB-AUTH
  - BE-AUTH-003
  - QA-WEB-BACKEND-SMOKE
---

# Authenticated Password Change UX

## 1. 목적

로그인 사용자가 이메일 복구나 외부 메일 provider 없이 현재 비밀번호를 확인하고 새 비밀번호로 안전하게 변경하는 Web UX를 제공한다.

## 2. 사용자 시나리오 한 줄 요약

사용자가 `/dashboard/settings` 프로필 탭에서 현재 비밀번호와 새 비밀번호를 입력하고, 변경 성공 후 로그아웃된 상태로 `/login`에 복귀한다.

## 3. 현재 상태

`/dashboard/settings` 프로필 탭의 인증 사용자 비밀번호 변경 UI와 canonical API 연동이 구현됐다. focused 14개와 전체 Web 429개 테스트, lint, production build가 PASS했다. 승인된 PostgreSQL mutation/readback과 격리 Playwright Browser/API 증거를 합산한 `TC-PWCHANGE-001~004` 제품 Prove도 PASS했다. 당시 historical visual-control 경로는 backend 0개로 도구 환경 `TOOL_BLOCKED`였으며, 제품 실패나 케이스 BLOCKED로 합치지 않는다.

## 4. 목표 상태

- `/dashboard/settings`의 기존 프로필 탭에 현재 비밀번호, 새 비밀번호, 새 비밀번호 확인 입력과 변경 동작을 제공한다.
- client validation은 누락, 새 비밀번호 8자 미만, 현재 비밀번호와 동일한 새 비밀번호, 새 비밀번호 확인 불일치를 접근 가능한 오류와 첫 오류 focus로 처리한다.
- `POST /api/v1/auth/password-change`에 `{currentPassword,newPassword}`만 전송한다.
- 표준 성공 응답의 `result.changed === true`를 확인하면 성공 toast를 표시하고 로컬 인증 상태를 정리한 뒤 `/login`으로 이동한다.
- 성공 응답은 token을 포함하거나 소비하지 않으며 Backend가 auth cookies를 제거하는 계약을 따른다.

## 5. 포함 범위

`/dashboard/settings` 프로필 탭 비밀번호 변경 form, 한국어 copy, validation/focus, loading 및 중복 제출 차단, canonical API 연동, 성공 toast와 로그인 redirect, focused Web tests와 settings regression 검증.

## 6. 제외 범위

`frontend-app/**`, 비밀번호 찾기 메일 송수신, SMTP/outbound provider, 비밀번호 재설정 링크 UI 변경, OAuth/SNS, 관리자에 의한 타 사용자 비밀번호 변경, Backend schema/migration/dependency 변경.

## 7. 필수 규칙 문서

`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로

`frontend-web/app/dashboard/settings/initData.jsx`, `frontend-web/app/dashboard/settings/view.jsx`, `frontend-web/app/dashboard/settings/lang.ko.js`와 직접 관련 focused test.

## 9. 우선 검토할 기존 자산

settings 프로필 탭의 기존 form/layout, 공통 Input/Button/Toast, 로그인 및 reset-password의 password validation·focus·loading 패턴, BFF auth cookie forwarding과 인증 상태 정리 동작.

## 10. 인터페이스

- `GET /dashboard/settings`: 인증된 설정 화면의 프로필 탭.
- `POST /api/v1/auth/password-change`
  - request JSON: `{currentPassword,newPassword}`
  - success `200`: 표준 성공 envelope의 `result.changed: true`; token field 없음; auth cookies 제거
  - current password mismatch `400`: `AUTH_400_CURRENT_PASSWORD_INVALID`
  - malformed JSON, 새 비밀번호 8자 미만 또는 현재 비밀번호와 동일한 새 비밀번호 `422`
  - current-password 시도/in-flight 한도 초과 `429`: 기존 safe error status에 표준 code/requestId만 표시
  - DB unavailable `503`

## 11. 데이터 / 상태 규칙

현재 비밀번호와 새 비밀번호는 제출에 필요한 동안만 form state에 보관하며 URL, storage, toast, console, analytics에 기록하지 않는다. 새 비밀번호 확인 값은 client 일치 검증에만 사용하고 API 요청에 포함하지 않는다. 성공 후 인증 상태를 재사용하지 않으며 `/login` redirect가 완료될 때까지 재제출을 막는다.

## 12. 완료 기준

- AC-01 `[TC-PWCHANGE-001]`: 필수값 누락, 새 비밀번호 8자 미만, 현재 비밀번호와 동일한 새 비밀번호, 새 비밀번호 확인 불일치는 요청 없이 각 입력의 접근 가능한 오류로 표시되고 첫 오류 입력에 focus된다.
- AC-02 `[TC-PWCHANGE-001]`: 유효 제출은 `{currentPassword,newPassword}`만 한 번 전송하며 loading 동안 form과 submit을 잠가 중복 제출을 차단한다.
- AC-03 `[TC-PWCHANGE-002]`: `AUTH_400_CURRENT_PASSWORD_INVALID`는 현재 비밀번호 입력에 계정 정보 노출 없는 오류를 표시하고 focus하며, 새 비밀번호 값은 지우고 사용자가 다시 시도할 수 있다.
- AC-04 `[TC-PWCHANGE-004]`: malformed/짧은 비밀번호 `422`, rate-limit `429`, DB unavailable `503`은 기존 settings safe 오류 패턴으로 안내하고, 비밀번호 원문이나 서버 내부 정보를 노출하지 않는다.
- AC-05 `[TC-PWCHANGE-003]`: 표준 성공 envelope의 `result.changed === true`는 성공 toast를 표시하고 인증 상태를 정리한 뒤 `/login`으로 redirect하며, token 응답이나 자동 재로그인을 기대하지 않는다.
- AC-06 `[TC-PWCHANGE-004]`: 기존 프로필 조회·수정과 settings tab 이동은 desktop/mobile에서 회귀하지 않고 label, autocomplete, aria-live 및 focus 계약을 유지한다.

## 13. 검증

Go-Check focused component/API interaction test로 AC-01~05를, 전체 settings regression으로 AC-06을 검증했고 Web smoke와 독립 Check가 PASS했다. Prove에서는 격리 Playwright로 client validation, deterministic focus, 잘못된 현재 비밀번호의 안전한 오류와 재시도, 중복 제출 1회 제한, 성공 toast, cookie 만료 및 `/login` 이동을 확인했다. 이전 비밀번호 `401`, 새 비밀번호 `200`, control access `200`은 runner API로 보조했고, PostgreSQL E2E가 atomic mutation과 이전 session/reset token 폐기 및 다른 사용자 비영향을 확인했다. 따라서 `TC-PWCHANGE-001~004` aggregate는 PASS다. 당시 historical visual-control 경로는 `TOOL_BLOCKED_extension_backend_zero`로 별도 기록하며, fallback screenshot은 기능 증거일 뿐 visual/design fidelity PASS 근거로 사용하지 않는다.

## 14. 리뷰 중점

비밀번호 원문 비노출, confirm 값 미전송, validation/focus 접근성, loading 중 중복 제출 차단, 오류 code별 안전한 UX, cookie 제거 뒤 인증 상태 정리와 `/login` redirect, 기존 settings/profile 회귀 여부.

## 15. 예외 / 에러 / 엣지 케이스

인증 만료 또는 없음, cross-origin 요청 거부, non-JSON 요청, 빈 현재 비밀번호, 새 비밀번호 8자 미만, 현재 비밀번호와 동일한 새 비밀번호, 새 비밀번호 확인 불일치, 잘못된 현재 비밀번호, 연속 클릭, `422`, `429`, `503`, 성공 응답 형식 불일치, redirect 직전 재제출, 좁은 viewport.

## 16. 실행 계약

Go 범위는 Web product/test 구현과 local safe validation이다. 이번 Prove에서는 사용자가 승인한 격리 DB mutation/readback과 local Playwright Browser/API만 실행했다. deploy, remote/server 작업과 VCS mutation은 실행하지 않았다. App port, 메일 provider, schema/migration/dependency 변경은 이 unit에 포함하지 않는다.

## 17. 결정 로그

2026-07-13: 별도 디자인 소스가 없어 기존 `/dashboard/settings` 프로필 탭과 인접 form/component 패턴을 fallback basis로 사용한다.
2026-07-13: canonical endpoint를 `POST /api/v1/auth/password-change`, request를 `{currentPassword,newPassword}`, success를 표준 envelope의 `result.changed: true`로 고정한다.
2026-07-13: 성공 시 Backend가 auth cookies를 제거하고 Web은 toast 후 `/login`으로 이동한다. token 응답과 자동 로그인은 제공하지 않는다.
2026-07-13: 변경 성공 뒤 이전 비밀번호가 거부된다는 계약을 보존하기 위해 현재 비밀번호와 동일한 새 비밀번호는 client에서 요청 전에 거부한다.
2026-07-13: 실제 브라우저에서 wrong-current `400` 직후 disabled input에 동기 focus가 실패하는 경합을 발견해 render commit 뒤 double `requestAnimationFrame`으로 live input을 focus하고 unmount 시 예약 frame을 취소하도록 보강했다.
2026-07-13: 승인된 PostgreSQL E2E와 격리 Playwright/API 증거를 합산해 `TC-PWCHANGE-001~004` 제품 Prove를 PASS 처리한다. 당시 historical visual-control backend 0개는 별도 도구 환경 blocker로 유지한다.

## 18. 관련 문서

`FE-WEB-AUTH`, `BE-AUTH-003`, `QA-WEB-BACKEND-SMOKE`.
