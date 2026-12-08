---
id: FE-WEB-PUBLIC-001
type: unit
domain: frontend-web
name: Public Entry and Sample Funnel
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-10
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/app/page.jsx
  - frontend-web/app/sample/**
  - frontend-web/app/portfolio/**
  - frontend-web/app/lib/component/EasyChart.jsx
  - frontend-web/app/lib/component/EasyTable.jsx
entrypoints:
  - /
  - /sample
  - /sample/*
interfaces:
  - GET /api/v1/sample/overview
verification:
  - TC-PUB-001~004
  - TC-TPL-003
  - TC-UICOMP-005
links:
  - FE-WEB-PUBLIC
  - QA-WEB-BACKEND-SMOKE
  - output/go-check/20260710-sample-display-polish.md
---

# Public Entry and Sample Funnel

## 1. 목적
공개 방문자가 랜딩, 샘플, 포트폴리오 화면을 통해 템플릿 가치를 확인할 수 있게 한다.

## 2. 사용자 시나리오 한 줄 요약
비인증 방문자가 `/`에서 시작해 `/sample`과 샘플 상세 화면으로 이동한다.

## 3. 현재 상태
공개 화면과 샘플 화면의 Go-Check 및 브라우저 Prove가 완료되어 historical `prove_pass`로 보존된다.

## 4. 목표 상태
공개 경로가 인증 없이 렌더링되고, CTA와 내비게이션이 일관되게 동작한다.

## 5. 포함 범위
랜딩, 공개 GNB, 샘플 허브, 샘플 상세, 포트폴리오 공개 진입.

## 6. 제외 범위
보호 대시보드, 로그인 세션 처리, App 포팅.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`, `docs/frontend-web/page-design-spec.md`.

## 8. 관련 코드 경로
`frontend-web/app/page.jsx`, `frontend-web/app/sample/**`, `frontend-web/app/portfolio/**`.

## 9. 우선 검토할 기존 자산
`docs_old/frontend-web/units/FE-WEB-PUBLIC-*.md`, 현재 route/view/lang 파일.

## 10. 인터페이스
`/`, `/sample`, `/sample/*`, `GET /api/v1/sample/overview`.

## 11. 데이터 / 상태 규칙
공개 화면은 인증 세션 없이 접근 가능해야 하며 사용자 민감정보를 요구하지 않는다.

## 12. 완료 기준
완료 판정은 QA master의 `TC-PUB-001~004`가 Go-Check/Prove 실행 매트릭스에서 필요한 범위만큼 PASS 또는 BLOCKED/FAIL로 명확히 판정되고, 공개 경로 콘솔/런타임 오류가 제품 FAIL로 남지 않을 때만 가능하다.

## 13. 검증
프론트 lint/test, 공개 경로 smoke, QA master trace 확인, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
공개/보호 경계, CTA 이동, 모바일 내비게이션, 하드코딩 문구 위치.

## 15. 예외 / 에러 / 엣지 케이스
백엔드 샘플 API 장애 시에도 공개 레이아웃은 깨지지 않아야 한다.

## 16. 실행 계약
Go 전 Ready-Set Completion Gate와 row closure가 닫혀야 한다.

## 17. 결정 로그
2026-06-04: Web+Backend active scope에 포함. App 포팅은 제외.

2026-07-10: 공개 샘플 판매 품질 보정을 `RS-004`의 좁은 Go-Check 대상으로 재설정했다. `/sample/dashboard`의 공용 차트/테이블 계약과 `/sample/portfolio`의 미리보기·아이콘·제안 표현만 포함하며 보호 대시보드와 App은 제외한다.

## 18. 관련 문서
`FE-WEB-PUBLIC`, `QA-WEB-BACKEND-SMOKE`, `docs/ops/qa-master-test-cases.md`, `docs/set/REBASELINE-20260710_sample-display-polish.md`.

## 19. 2026-07-10 Sample Display Polish 계약

- 목표: `/sample/dashboard`의 차트 라벨 잘림·범례 충돌과 모바일 표 발견성 문제를 공용 컴포넌트 계약에서 해결하고, `/sample/portfolio`를 공개 판매 샘플로 보기에 충분한 수준으로 마감한다.
- 디자인 기준: 별도 시안 없이 현 컴포넌트 라이브러리, 인접 샘플 화면, 2026-07-09 배포 스크린샷을 사용한다.
- 완료 조건: `SDP-AC-01~07`, `TC-TPL-003`, `TC-UICOMP-005`, `TC-PUB-003`을 현재 실행 증거로 판정한다.
- 제외: 보호 `/dashboard/**`, Backend, App, 배포, DB, VCS 변경.

## 20. 2026-07-10 Go-Check 결과

- 결과: `PASS / READY_FOR_PROVE`.
- 자동 검증: lint 경고 0, frontend tests 40 files / 156 tests, Next production build PASS, changed/all rule-gate finding 0.
- 기능 smoke: `/sample`, `/sample/dashboard`, `/sample/portfolio` 데스크톱·390px 모바일 실제 렌더와 이동 PASS, console error 0 / warning 0.
- 증거: `output/go-check/20260710-sample-display-polish.md`, `logs/playwright-qa-20260710/sample-display-polish/`.
- 최종 Prove: 공개 배포 후 당시 승인된 visual-control 도구에서 포트폴리오, 샘플 허브, 대시보드, CRUD 검색, 관리자 사용자/설정, 컴포넌트 카탈로그를 확인했다. 데스크톱/390px에서 console error 0 / warning 0, 최종 문서 가로 넘침 0이다.
- Prove 증거: `output/prove/20260710-kmong-public-sample.md`, `logs/prove/20260710-kmong-final/`.
