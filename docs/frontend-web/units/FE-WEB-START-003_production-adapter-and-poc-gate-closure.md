---
id: FE-WEB-START-003
type: unit
domain: frontend-web
name: Production Build Adapter Selection (Nitro vs srvx) & G1-G7 Gate Closure
status: set
spec_status: set
build_status: implemented
verification_status: check_passed
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-08
last_verified_at: 2026-12-08
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/pnpm-lock.yaml
  - frontend-web/packages/api-codegen/sdk.mjs
  - frontend-web/apps/web/vite.config.ts
  - frontend-web/apps/web/package.json
  - frontend-web/apps/web/adapters/**
  - frontend-web/apps/web/src/server/srvxEntry.ts
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/lib/api/requestTarget.ts
  - frontend-web/apps/web/src/lib/api/generated/**
  - frontend-web/apps/web/tools/**
  - frontend-web/apps/web/tests/artifact/**
  - docs/architecture/start-adapter-adr.md
entrypoints:
  - /login
  - /dashboard/tasks
  - /api/bff/$
interfaces:
  - pnpm -C frontend-web --filter @myweb/web run build:nitro
  - pnpm -C frontend-web --filter @myweb/web run build:srvx
  - pnpm -C frontend-web --filter @myweb/web run build:prod
verification:
  - docs/qa/QA-FE-WEB-START-003.md
  - TC-START-007, TC-ROUTE-001, TC-ROUTE-002
links:
  - FE-WEB-START
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-START-003: Production Build Adapter Selection (Nitro vs srvx) & G1-G7 Gate Closure

## 1. 목적

실제 프로덕션 빌드(`127.0.0.1:4100`)에서 Nitro와 srvx 어댑터를 비교 측정해 최종 어댑터(`build:prod` alias)를 확정하고, Stage 2 진입 하드 게이트인 `G1`–`G7` 전 항목 통과 판정서(`output/go-check/fe-web-start-003/poc-gate-verdict.json`)를 발행한다.

## 2. 사용자 시나리오 한 줄 요약

채택된 프로덕션 빌드 서버가 정적 자산·SSR 스트림·복수 `Set-Cookie`·요청별 CSP nonce·SIGTERM 정상 종료와 `G1`–`G7` 및 대표 로그인→목록→필터→로그아웃 흐름을 모두 통과한다.

## 3. 현재 상태

`FE-WEB-START-002`에서 기능·보안·Compiler·EasyObjRef 및 기본 프로덕션 빌드 G1–G5가 구현되어 있다.

## 4. 목표 상태

Nitro vs srvx 비교 ADR 기록, 채택 어댑터 `build:prod` 고정, `G1`–`G7` 전 항목 재실행 PASS 및 `poc-gate-verdict.json` (`all_passed: true`) 생성, Start 프리셋 `--all` 0/0/0.

## 5. 포함 범위

- `vite.config.ts` / `package.json`에 Nitro(`build:nitro`), srvx(`build:srvx`), 채택 어댑터(`build:prod`) 스크립트 구성
- `tools/artifact-test.mjs`로 두 어댑터의 정적 자산, SSR stream, 복수 `Set-Cookie`, CSP nonce, SIGTERM 배수 비교
- `docs/architecture/start-adapter-adr.md` ADR 기록 (양쪽 통과 시 Nitro 채택, 둘 다 실패 시 Stage 2 진입 중단)
- 채택 어댑터 기준 `G1`–`G7` 전체 재실행 및 `output/go-check/fe-web-start-003/poc-gate-verdict.json` (`all_passed: true`) + `tanstack-start-detector-coverage.md` 수동 규칙 ledger 기록

## 6. 제외 범위

- Backend v2 코드 변경 (Stage 1 게이트 통과 후 Stage 2에서 시작)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/apps/web/vite.config.ts`
- `frontend-web/apps/web/package.json`
- `frontend-web/apps/web/tools/**`
- `frontend-web/apps/web/tests/artifact/**`
- `docs/architecture/start-adapter-adr.md`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-START-003.md`

## 10. 인터페이스

- `pnpm -C frontend-web --filter @myweb/web run build:nitro`
- `pnpm -C frontend-web --filter @myweb/web run build:srvx`
- `pnpm -C frontend-web --filter @myweb/web run build:prod`

## 11. 데이터 / 상태 규칙

- 개발 서버(`vite dev`) 결과가 아닌 **실제 프로덕션 빌드 실행 산출물(`127.0.0.1:4100`)**로만 `G1`–`G7`을 판정한다.
- 양쪽 어댑터 모두 실패하면 Stage 2를 시작하지 않고 원인 보고 후 중단한다.
- Stage 1에서는 v1 Backend 잔존 오류와 섞이지 않도록 `--preset tanstack-start-frontend-rule-preset --all --fail-on-warn`으로 Start 전체 0/0/0을 검증한다.

## 12. 완료 기준

- AC-01: `build:nitro`와 `build:srvx` 결과를 동일 기준(정적 자산·stream·복수 `Set-Cookie`·nonce·SIGTERM)으로 비교하고 ADR에 채택 근거를 기록하며 채택 어댑터를 `build:prod`로 고정한다. → TC-START-007 ([시나리오](../../qa/QA-FE-WEB-START-003.md#ac-01))
- AC-02: 채택된 `build:prod` 프로덕션 서버에서 `G1`–`G7` 전 항목과 대표 흐름(`login-list-filter-logout`)이 모두 PASS하고 `output/go-check/fe-web-start-003/poc-gate-verdict.json`에 `all_passed: true`가 기록된다. → TC-START-007 ([시나리오](../../qa/QA-FE-WEB-START-003.md#ac-02))
- AC-03: `hwi-rule-gate --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn` 0/0/0 및 수동 규칙 ledger 누락 0건. → TC-START-007, TC-ROUTE-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-START-003.md#ac-03))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web run build:nitro && pnpm -C frontend-web --filter @myweb/web run build:srvx && pnpm -C frontend-web --filter @myweb/web run build:prod && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated && pnpm -C frontend-web --filter @myweb/web run artifact:test headers isolation trust ime adapters login-list-filter-logout && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-START-003.md` (TC-START-007, TC-ROUTE-001, TC-ROUTE-002)
- Prove 기대: 채택 어댑터(`build:prod`) 프로덕션 서버에서 G1–G7 전체 재현 PASS.

## 14. 리뷰 중점

- 실제 프로덕션 빌드 산출물 검증 여부(dev 서버 대체 금지)
- 복수 `Set-Cookie` 헤더 손실/병합 버그 여부
- SIGTERM 수신 시 진행 중 요청 배수 및 정상 종료(exit 0)

## 15. 예외 / 에러 / 엣지 케이스

- Nitro에서 특정 Vite 8 플러그인 충돌 시 srvx로 폴백하되 동일 `build:prod` 및 G1–G7 기준 적용
- 응답 스트리밍 중 헤더 중복 또는 nonce 누락 발생 시 즉시 FAIL 처리

## 16. 실행 계약

- 단계: Stage 1 (`V2-003`, queue order `3`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용 (Stage 2 진입 게이트 판정은 메인 소유)
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-start-003/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: `output/go-check/fe-web-start-003/poc-gate-verdict.json` (`all_passed: true`)을 Stage 2 진입 하드 게이트로 확정.
- 2026-12-08: Go 구현(`ba52e133-d271-448e-b445-09b07f7a6c7c`) + 독립 Check 리뷰(`f74d0839-f6ed-4ff8-a51a-5f742b9bb925`, PASS 0 P0 / 0 P1 / 6 P2, Stage 2 진입 동의) + 메인 최종 검증 완료. Nitro vs srvx 동률 PASS → Nitro 채택(`build:prod`), `G1`–`G7` 전 항목 PASS(`all_passed: true`), 빌드 경고 0건. 비차단 P2-A/B/C/E는 Stage 3 첫 FE Unit(`V2-009` `FE-WEB-AUTH-004`)에서, P2-F(`docs/contracts/**` 추적)는 `V2-012`에서 일괄 해소.

- 2026-12-12: 빌드 어댑터(`build:prod` = Nitro)와 `G1`–`G7` 판정은 유지된다. 규칙 정본만 `tanstack-start-rule-preset`으로 바뀌었고, `px`-only·Valtio Easy 계약은 `FE-WEB-START-004`에서 대체됐다. 이후 컴파일러/아티팩트 기준은 Core 8뷰 + Showcase 9뷰 + 도달 UI/form 어댑터다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-START-003.md`
