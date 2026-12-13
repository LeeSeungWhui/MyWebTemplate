---
id: BE-PLATFORM-005
type: unit
domain: backend
name: VCS Tracking, CI Matrix, HWI Sync & Clean-Checkout Reproducibility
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
  - .gitignore
  - frontend-web/.gitignore
  - env.sh
  - pyproject.toml
  - .github/workflows/**
  - scripts/cli/doc_sync_check_pst.py
  - scripts/cli/qa_case_sync_pst.py
  - scripts/cli/seed_demo_user.py
  - backend/config.example.ini
  - backend/run.sh
  - backend/tests/test_bff_session_store.py
  - docs/hwi-work-profile.md
  - frontend-web/apps/showcase/src/components/EasyEditor.tsx
  - frontend-web/apps/showcase/src/components/PdfViewer.tsx
  - frontend-web/apps/showcase/tests/components.test.tsx
  - README.md
entrypoints:
  - README.md
interfaces:
  - python3 scripts/cli/doc_sync_check_pst.py .
  - python3 scripts/cli/qa_case_sync_pst.py .
verification:
  - docs/qa/QA-BE-PLATFORM-005.md
  - TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002
links:
  - BE-PLATFORM
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-PLATFORM-005: VCS Tracking, CI Matrix, HWI Sync & Clean-Checkout Reproducibility

## 1. 목적

로컬 `.git/info/exclude`에만 숨겨져 있던 `docs/`·`scripts/cli/`·계약·CI·설정 예시를 정상 추적 구조로 정비하고(기존 추적 중인 `frontend-web/config_prod.ini` 추적 해제 및 새로 드러나는 비추적 파일 `.gitignore` 정리 포함), 제3자가 새 클론 + 빈 테스트 PostgreSQL 17에서 그대로 빌드·검증할 수 있는 재현성을 완성한다.

## 2. 사용자 시나리오 한 줄 요약

제3자가 저장소를 새로 클론해 빈 PostgreSQL 17(`mywebtemplate_test`)만 띄운 뒤 Quickstart 절차대로 frozen install → Alembic upgrade → 테스트 → 프로덕션 기동을 실행해 로그인·목록까지 재현한다.

## 3. 현재 상태

`.git/info/exclude`가 `docs/`·`scripts/`를 무시하고 있으며, 이미 추적 중인 `frontend-web/config_prod.ini`와 CI 워크플로우·`qa_case_sync_pst.py` AC 범위 검증·clean-checkout 검증이 미정비 상태다.

## 4. 목표 상태

`.gitignore`·`env.sh`·`.github/workflows/*`·`docs/`·`scripts/cli/`·`docs/contracts/` 추적 편입(승인 후 VCS 반영, `frontend-web/config_prod.ini` 추적 해제), 새 클론에서 policy/QA/rule-gate 0/0/0 + 활성 체크아웃 snapshot re-pin 후 `doc_sync`/`validate_project_adapter` 0/0/0.

## 5. 포함 범위

- `.gitignore` 정비 및 `.git/info/exclude` 의존 제거: 새로 노출되는 로컬 전용 파일/심볼릭링크 사전 목록화 후 `.gitignore`에 정리, 이미 추적 중인 `frontend-web/config_prod.ini`는 `git rm --cached`로 추적 해제(실제 비밀 설정 `backend/config.ini`, `config_prod.ini`, `.env*` 제외 유지)
- `.github/workflows/` CI 파이프라인: FE(Node 26, Biome, ESLint, TS 7 `tsgo`, TS 6 `verify-generated`, Vitest, Compiler build, `hwi-rule-gate`) + BE(Python 3.14 & 3.15 매트릭스, `uv sync --locked`, `ruff`, `ty`, Alembic, PostgreSQL 17 통합 pytest, `hwi-rule-gate`)
- `scripts/cli/doc_sync_check_pst.py` 및 `qa_case_sync_pst.py`(Unit AC 범위 실검증 보강) 정합화 + 활성 체크아웃 Completion snapshot re-pin 절차 반영
- `env.sh`, `config.example.ini`, `config.test.ini` 템플릿, Quickstart 문서 및 새 임시 디렉터리 클론 기반 재현성 리허설(새 클론에서는 자기참조 순환 방지를 위해 `--policy-only` + `qa_sync` + `rule_gate --all` 검증, 활성 체크아웃에서는 re-pin 후 `doc_sync` + `validate_project_adapter` 검증)

## 6. 제외 범위

- 운영 서버 컷오버 (`FE-WEB-RELEASE-001` `TC-PROVE-004` 담당) 및 운영 비밀키 커밋
- `frontend-app/**` CI 활성화

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `.gitignore`
- `frontend-web/.gitignore`
- `env.sh`
- `pyproject.toml`
- `.github/workflows/**` (`backend.yml`, `frontend-web.yml`)
- `scripts/cli/doc_sync_check_pst.py`
- `scripts/cli/qa_case_sync_pst.py`
- `scripts/cli/seed_demo_user.py`
- `backend/config.example.ini`
- `backend/run.sh`
- `backend/tests/test_bff_session_store.py`
- `docs/hwi-work-profile.md`
- `frontend-web/apps/showcase/src/components/EasyEditor.tsx`
- `frontend-web/apps/showcase/src/components/PdfViewer.tsx`
- `frontend-web/apps/showcase/tests/components.test.tsx`
- `README.md` (삭제된 `backend/requirements.txt` 제거 완료)

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-PLATFORM-005.md`

## 10. 인터페이스

- `python3 scripts/cli/doc_sync_check_pst.py .`
- `python3 scripts/cli/qa_case_sync_pst.py .`

## 11. 데이터 / 상태 규칙

- 비밀값·실제 운영 `config_prod.ini`·`backend/config.ini`·토큰·개인정보는 절대 추적 대상에 포함하지 않는다.
- 공용 설정 hydration은 공개 키 allowlist만 허용한다.
- VCS 커밋/태그 푸시 및 Completion snapshot re-pin은 사용자 승인 하에 수행한다.

## 12. 완료 기준

- AC-01: 새 클론에서 `validate_project_adapter.py --policy-only`, `qa_case_sync_pst.py .`, `hwi-rule-gate --all --fail-on-warn`이 0/0/0이고, 활성 체크아웃 re-pin 후 `doc_sync_check_pst.py .` 및 `validate_project_adapter.py`가 0/0/0이다. → TC-BEASYNC-010 ([시나리오](../../qa/QA-BE-PLATFORM-005.md#ac-01))
- AC-02: CI가 Web·Showcase 각각의 프로덕션 build/tsgo 및 manifest·3파일/importProtection 근거, codegen TS 6·Compiler·rule-gate와 BE Python 3.14/3.15·Alembic·PostgreSQL 17 게이트를 모두 검증한다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. → TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002 ([시나리오](../../qa/QA-BE-PLATFORM-005.md#ac-02))
- AC-03: 새 임시 클론 + 빈 테스트 PG 17(`mywebtemplate_test`) 환경에서 frozen install → `alembic upgrade head` → `/readyz` → 로그인 → 목록 조회가 skip 0으로 재현된다. → TC-BEASYNC-010 ([시나리오](../../qa/QA-BE-PLATFORM-005.md#ac-03))
- AC-04: `git ls-files` 감사 결과 시크릿/실설정(`frontend-web/config_prod.ini`, `backend/config.ini`, `.env*`) 추적 0건 및 `.git/info/exclude` 제거 후 의도치 않은 비추적 파일 0건이다. 이 클린 클론/추적 감사는 유지한다. V2-013은 별도로 스테이징 전 deploy/** 작업 트리 내용까지 직접 검사하며 두 증거는 서로 대체하지 않는다. → TC-BEASYNC-010 ([시나리오](../../qa/QA-BE-PLATFORM-005.md#ac-04))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && python3 scripts/cli/qa_case_sync_pst.py . && /home/hwi/.hwi/runtimes/hwi-skills/bin/python /home/hwi/.omp/agent/skills/hwi-work-harness/scripts/validate_project_adapter.py . --profile docs/hwi-work-profile.md --policy-only && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/showcase exec biome check . && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run && pnpm -C frontend-web --filter @myweb/showcase run compiler:check && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-PLATFORM-005.md` (TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002)
- Prove 기대: 새 클론 + 빈 `mywebtemplate_test` (PostgreSQL 17) + frozen install + 전 게이트 0/0/0 + 시크릿 추적 0건 재현 증거.

## 14. 리뷰 중점

- `frontend-web/config_prod.ini` 추적 해제 및 `.gitignore` 시크릿 차단 여부
- 새 클론 검증과 활성 체크아웃 re-pin 검증의 자기참조 순환 해소 여부
- CI에서 PG 통합 테스트가 `skip 0`으로 강제되는지

## 15. 예외 / 에러 / 엣지 케이스

- 서브디렉터리 없는 빈 환경에서 `LOG_DIR` 미존재 시에도 콘솔 JSON 로깅으로 정상 기동

## 16. 실행 계약

- 단계: Stage 3 (`V2-012`, queue order `12`)
- 소유 경계: 단일 `coder` 워커(VCS 커밋·`git rm --cached`·re-pin 승인 경계는 메인 태스크 소유) → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-platform-005/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: `frontend-web/config_prod.ini` 추적 해제 및 새 클론 `--policy-only` / 활성 체크아웃 re-pin 분리 확정.
- 2026-12-08: `BE-PLATFORM-002` Check R2 인계(P2-5)로 clean-clone CI의 `config.test.ini` (`port = 4101`) 생성·`config.example.ini` quickstart 정렬 및 `backend/run.sh` (`uv run` 래퍼) 실실행/SIGTERM 검증을 본 Unit에서 완결.
- 2026-12-08: `BE-PLATFORM-003` Check R2/R3 인계 — `.github/workflows/backend.yml`의 단일 `postgres` superuser 구성(`:18,:22,:30,:60`)을 `myweb_migrator`/`myweb_app` 역할 분리 + default ACL + `[DATABASE_MIGRATOR]` + `reset → alembic upgrade head` + Python 3.14/3.15 매트릭스로 개편(정비 전 부분 푸시 시 `conftest.py` `UsageError` 즉시 실패 확정). `.git/info/exclude:2`로 미추적 중인 `scripts/cli/seed_demo_user.py` 추적 복구 및 `ruff`/`ty` 범위 편입, `config.example.ini`에 `[DATABASE_MIGRATOR]` 예시 추가. (R2 `P2-B` 3건 및 PG 17 실측은 `BE-PLATFORM-003` R3에서 선행 해소 완료, 라이브 `P2-A` 하드닝은 Stage 4 Cutover 직전 적용 확정.)
- 2026-12-08: `BE-AUTH-004` (`V2-006`) Check R2 메모 — `backend/config.example.ini`의 PostgreSQL 기본값 및 `[DATABASE_MIGRATOR]` 예시는 `V2-006` R2에서 선행 반영 완료. 본 Unit에서는 clean-clone quickstart 기준 최종 일치 여부 및 `MYWEB_STATE_TAG_SECRET` 문서·CI env 정합성까지 검증한다.
- 2026-12-08: `V2-012` (`BE-PLATFORM-005`) Go + R1/R2 독립 Check 완료(`output/review/20261208-v2-012-be-platform-005-check-review.md`, R2 `CONDITIONAL_PASS` P0 0 / P1 0 / P2 3; `N-1` `READY-SET-COMPLETION:98` `archive/v1-next` SHA 복원 및 `N-3` 본문 §8 동기화 즉시 완료, `N-2` `seed_demo_user.py` `resolveRuntimeMode(config)` 정렬 및 re-pin frontmatter-only 문구는 `V2-013` Go 선행 보강으로 인계). 로컬 커밋 `1f36327` (`git push` 없음), `actionlint` v1.7.12 오류 0, Python 3.14.5·3.15.2 각각 766/766 PASS(skip 0, warn 0), 클린 클론 + 활성 체크아웃 re-pin 전 게이트 0/0/0 확인.

- 2026-12-12: CI·재현성 기준에 `biome check . --error-on-warnings`, 39개 RC/TS 원장, Core OFF `check_ui_artifact.py ssr ... --sbom ... --retired valtio`, doc/QA sync가 추가됐다. GitHub-hosted 러너의 `not_applicable_hosted_runner` 정책과 hwiServer 로컬 차단 게이트 우선 원칙은 그대로다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-PLATFORM-005.md`
