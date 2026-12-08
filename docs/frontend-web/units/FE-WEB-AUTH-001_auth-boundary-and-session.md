---
id: FE-WEB-AUTH-001
type: unit
domain: frontend-web
name: Auth Boundary and Session UX
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-12
last_verified_at: 2026-07-12
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/app/login/**
  - frontend-web/app/signup/**
  - frontend-web/app/forgot-password/**
  - frontend-web/proxy.js
entrypoints:
  - /login
  - /signup
  - /forgot-password
interfaces:
  - POST /api/v1/auth/login
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/passwordResetRequest
  - GET /api/session/bootstrap
  - /api/bff/*
verification:
  - TC-AUTH-001~004
  - TC-SESSION-001~004
links:
  - FE-WEB-AUTH
  - BE-AUTH
  - QA-WEB-BACKEND-SMOKE
---

# Auth Boundary and Session UX

## 1. 목적
웹 인증 화면과 세션 복귀 UX를 Backend 인증 API와 일관되게 연결한다.

## 2. 사용자 시나리오 한 줄 요약
사용자가 로그인/회원가입/비밀번호 찾기 경로를 이용하고 보호 경로로 안전하게 복귀한다.

## 3. 현재 상태
인증 화면 접근성/검증 보완과 화면 단위 테스트를 완료했다. 전체 프론트 54파일/406테스트, Backend 인증 집중 73테스트, 린트, 빌드, 룰게이트, 독립 Check, 배포 브라우저 Prove가 통과했다. 데모 fixture 드리프트를 복구한 뒤 실제 로그인·새로고침·업무/설정 이동·로그아웃·보호 경로 재차단까지 PASS했다.

## 4. 목표 상태
비인증 사용자는 공개 auth 경로에 접근하고, 보호 경로 접근 시 안전하게 로그인으로 유도된다.

## 5. 포함 범위
로그인, 회원가입, 비밀번호 찾기, next/nx 복귀, refresh/bootstrap UX, 화면 단위 회귀 테스트.

## 6. 제외 범위
App 토큰 계약, OAuth/SNS, 운영 배포 쿠키 속성 실측.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로
`frontend-web/app/login/**`, `frontend-web/app/signup/**`, `frontend-web/app/forgot-password/**`, `frontend-web/proxy.js`.

## 9. 우선 검토할 기존 자산
`docs_old/frontend-web/units/FE-WEB-AUTH-*.md`, Backend `BE-AUTH` 문서, auth tests.

## 10. 인터페이스
`/login`, `/signup`, `/forgot-password`, `/api/session/bootstrap`, `/api/bff/*`. 비밀번호 재설정 요청은 Backend가 보존한 1세그먼트 호환 경로 `/api/v1/auth/passwordResetRequest`를 현재 Web 계약으로 사용한다.

## 11. 데이터 / 상태 규칙
Web은 HttpOnly cookie 중심 계약이며 access/refresh token을 브라우저 JSON 본문에 노출하지 않는다.

## 12. 완료 기준
완료 판정은 `TC-AUTH-001~004`, `TC-SESSION-001~004`, Backend auth smoke가 실행 매트릭스에서 PASS 또는 BLOCKED/FAIL로 명확히 판정되고 redirect/cookie 계약이 문서와 일치할 때만 가능하다. 현재 매트릭스는 PASS 8 / BLOCKED 0 / FAIL 0 / NOT_RUN 0이며 검증 상태는 `prove_pass`다.

## 13. 검증
auth 화면 Vitest, proxy/BFF/session bootstrap Vitest, Backend auth pytest, 안전한 로컬 브라우저 smoke, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
open redirect 방어, cookie 경계, 401/refresh 재시도, 접근성 라벨.

## 15. 예외 / 에러 / 엣지 케이스
잘못된 next, 만료 refresh, API 401/422/409, DB 미준비 상태.

## 16. 실행 계약
BE-AUTH 단위와 함께 Go-Check 순서를 맞춘다.

## 17. 결정 로그
2026-06-04: App auth는 포팅 단계까지 제외한다.
2026-07-12: 현재 배포 기준선에서 Web auth만 재개한다. 실계정 로그인, 회원가입, 비밀번호 재설정 메일처럼 DB/외부 상태를 바꾸는 검증은 별도 승인 전까지 제외한다.
2026-07-12: 구현·Check는 PASS. `TC-AUTH-002`, `TC-SESSION-003`은 유효 인증 fixture/세션 상태 변경 승인이 없어 BLOCKED로 남긴다.
2026-07-12: 커밋 `4b6d3b4`를 `origin/main`에 푸시하고 Web 서비스를 재배포했다. 공개 Web/API 기본 smoke와 `/signup`, `/forgot-password` 배포 마크업 확인은 PASS다.
2026-07-12: 사용자 승인 후 데모 계정 비밀번호 해시 1행의 fixture drift를 트랜잭션으로 복구했다. 배포 Playwright에서 `TC-AUTH-002`, `TC-SESSION-003`을 PASS로 닫아 전체 Auth/Session 8행이 `prove_pass`다.

## 18. 관련 문서
`FE-WEB-AUTH`, `BE-AUTH`, `QA-WEB-BACKEND-SMOKE`.
