---
id: FE-WEB-PLATFORM-001
type: unit
domain: frontend-web
name: Next Runtime and Component System
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-12
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/app/api/**
  - frontend-web/app/common/**
  - frontend-web/app/lib/**
  - frontend-web/proxy.js
  - frontend-web/package.json
entrypoints:
  - /api/session/bootstrap
  - /api/bff/*
interfaces:
  - GET /api/session/bootstrap
  - ALL /api/bff/*
verification:
  - TC-FEPLAT-001~004
links:
  - FE-WEB-PLATFORM
  - FRAMEWORK-VERSION-DECISION-20260604
  - QA-WEB-BACKEND-SMOKE
---

# Next Runtime and Component System

## 1. 목적
Next.js 런타임, BFF, proxy, 공통 컴포넌트와 dependency baseline을 Web 구현의 기반으로 고정한다.

## 2. 사용자 시나리오 한 줄 요약
모든 Web 화면이 동일한 런타임/컴포넌트/데이터 규칙으로 렌더링되고 API를 호출한다.

## 3. 현재 상태
Node 26.3.0, Next 16.2.7, React 19.2.7, Tailwind 4.3.0 기준으로 Web dependency-upgrade pass를 수행했다. Next 16 Turbopack build는 통과했고, 인증 가드 파일은 Next 16 권장 `proxy.js`로 전환했다. 남은 항목은 runtime config trace warning과 Node 26/Vitest `[DEP0205] module.register()` 경고 추적이다.

## 4. 목표 상태
Next 16/React 19.2/Tailwind 4.3 baseline을 Web template 기준으로 고정하고, App SDK/RN 업그레이드는 App 포팅 재개 전까지 분리한다.

## 5. 포함 범위
proxy, BFF, session bootstrap, component library, API runtime, dependency baseline 문서화.

## 6. 제외 범위
App SDK/RN 업그레이드, 운영 배포, shared rule-gate baseline 대량 정리.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`, `docs/architecture/framework-version-decision.md`.

## 8. 관련 코드 경로
`frontend-web/app/api/**`, `frontend-web/app/common/**`, `frontend-web/app/lib/**`, `frontend-web/package.json`.

## 9. 우선 검토할 기존 자산
`docs_old/frontend-web/units/FE-WEB-PLATFORM-*.md`, package manifest/lock, rule-gate scripts.

## 10. 인터페이스
`/api/session/bootstrap`, `/api/bff/*`, shared component exports.

## 11. 데이터 / 상태 규칙
서버/클라이언트 API 경계는 표준 응답, requestId, cookie/Bearer 전환 규칙을 유지한다.

## 12. 완료 기준
완료 판정은 `TC-FEPLAT-001~004`, lint/test, rule-gate, dependency decision doc가 실행 매트릭스와 증거에서 일치할 때만 가능하다.

## 13. 검증
프론트 lint/test, rule-gate, QA trace sync, package baseline review, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
dependency drift, BFF cookie rewrite, proxy matcher, component state consistency.

## 15. 예외 / 에러 / 엣지 케이스
Next major upgrade 요구, eslint-config-next patch mismatch, stale lockfile, SSR/CSR data mismatch.

## 16. 실행 계약
대형 업그레이드는 기능 Go-Check와 섞지 않는다. 이번 Node/Next/React/Tailwind 업그레이드는 별도 dependency-upgrade pass로 수행됐고, 이후 기능 단위에서는 추가 major upgrade를 새 승인 없이 섞지 않는다.

## 17. 결정 로그
2026-06-04: Node 26.3.0, Next 16.2.7, React 19.2.7, Tailwind 4.3.0을 Web baseline으로 채택했다. Next 16 Turbopack build와 latest shared `hwi-rule-gate` changed scan은 통과했다. 인증 가드는 `frontend-web/proxy.js`로 전환했다. Turbopack runtime config trace warning과 Node 26/Vitest `[DEP0205] module.register()` 경고는 후속 cleanup 항목으로 추적한다.

## 18. 관련 문서
`FE-WEB-PLATFORM`, `FRAMEWORK-VERSION-DECISION-20260604`, `QA-WEB-BACKEND-SMOKE`.
