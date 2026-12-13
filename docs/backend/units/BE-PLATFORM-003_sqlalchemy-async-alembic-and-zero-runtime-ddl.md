---
id: BE-PLATFORM-003
type: unit
domain: backend
name: SQLAlchemy 2.1 Async, Alembic 0001_v2_initial & Zero Runtime DDL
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
  - backend/pyproject.toml
  - backend/uv.lock
  - backend/ty-baseline.json
  - backend/alembic.ini
  - backend/alembic/**
  - backend/db/**
  - backend/server.py
  - backend/lib/Database.py
  - backend/lib/Idempotency.py
  - backend/lib/ServiceError.py
  - backend/lib/Transaction.py
  - backend/router/TransactionRouter.py
  - backend/service/**
  - backend/query/**
  - backend/tests/conftest.py
  - backend/tests/db_support.py
  - backend/tests/test_alembic_db_guard.py
  - backend/tests/test_async_database_sqlite.py
  - backend/tests/test_dashboard_service.py
  - backend/tests/test_database_core_safety.py
  - backend/tests/test_database_migrator_role.py
  - backend/tests/test_reset_test_schema.py
  - backend/tests/test_transaction_connection_errors.py
  - scripts/cli/seed_demo_user.py
entrypoints:
  - /readyz
interfaces:
  - alembic upgrade head
  - alembic check
  - GET /readyz
verification:
  - docs/qa/QA-BE-PLATFORM-003.md
  - TC-BEASYNC-003, TC-BEASYNC-004
links:
  - BE-PLATFORM
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-PLATFORM-003: SQLAlchemy 2.1 Async, Alembic 0001_v2_initial & Zero Runtime DDL

## 1. 목적

PostgreSQL 17 기준 `sqlalchemy[asyncio]`(`greenlet` 명시) + `asyncpg` + `Alembic` `0001_v2_initial`(`T_TEST_TRANSACTION` 포함 + 구 SQL 2건 통합)을 도입하고, 런타임 DDL(`AuthService.py`, `Idempotency.py`, `SampleService.py`) 전면 제거 및 `Database.py`/`Transaction.py` 룰게이트 위반 해소 후 DDL 불가 `myweb_app` role로 동작하게 한다.

## 2. 사용자 시나리오 한 줄 요약

빈 테스트 PostgreSQL 17 데이터베이스(`mywebtemplate_test`, `BACKEND_CONFIG=config.test.ini`)에 `myweb_migrator` 계정으로 `alembic upgrade head`만 실행한 뒤, DDL 권한이 없는 `myweb_app` 계정으로 서버와 테스트 본체를 실행해 `/readyz`·가입·로그인·목록 조회·savepoint가 에러 없이 통과한다.

## 3. 현재 상태

동기 SQLAlchemy 2.0, `backend/migrations/20260711_*.sql`·`20260713_*.sql` 수동 스크립트, `conftest.py:62-122` 런타임 DDL, `AuthService.py:100`/`Idempotency.py:90-99`/`SampleService.py:734-737` 런타임 DDL이 존재한다.

## 4. 목표 상태

Async engine/pool(lifespan 관리), 트랜잭션당 단일 `AsyncConnection`/`AsyncSession`, `0001_v2_initial`(구 SQL + `T_TEST_TRANSACTION` 포함), `alembic check` PASS, 런타임 DDL 0건, `conftest.py` DDL을 `myweb_migrator`로 분리하고 앱 실행은 DDL 불가 `myweb_app` 검증 PASS.

## 5. 포함 범위

- Alembic `backend/alembic/env.py`가 연결 전 실제 DB 대상으로 `lib.Config.ensureAllowedDatabaseTarget(dbType, database)`를 호출해 `dev`/`test`/`prod`/미지정/알 수 없는 값 × 모든 DB 타입에서 `MYWEB_ALLOW_NON_TEST_DB=1` 없는 non-`_test` 대상을 거부하고 연결 시도 0건을 명령 증거로 증명 (`TC-BEASYNC-002` Alembic 절반 인계 완결)
- `backend/alembic.ini`, `backend/alembic/`, `backend/db/metadata.py` 및 `0001_v2_initial` 작성(`T_USER`, `T_USER_LOG`, `T_DATA`, `T_TOKEN`, `T_REQUEST_IDEMPOTENCY`, `T_PASSWORD_RESET_TOKEN`, `T_TEST_TRANSACTION`, 및 기존 Sample 런타임이 참조하는 `T_SAMPLE_CONFIG`, `T_SAMPLE_TASK`, `T_SAMPLE_FORM_SUBMIT`, `T_SAMPLE_ADMIN_USER`; `T_BFF_SESSION`/`T_BFF_SESSION_REVOCATION`은 `BE-AUTH-005`의 `0003_bff_session_store` 소유) + 기존 `backend/migrations/20260711_*.sql`·`20260713_*.sql` 스키마 통합 후 제거 + 가드된 `mywebtemplate_test` schema reset·권한 재부여 CLI(`cd backend && MYWEB_TEST_DB_MUTATION_APPROVED=1 BACKEND_CONFIG=config.test.ini uv run --no-sync python -m db.reset_test_schema`): 연결 전 8중 가드(`MYWEB_TEST_DB_MUTATION_APPROVED=1`, 명시 `BACKEND_CONFIG`, `config.ini` 거부, 두 섹션 PG, `_test` 접미사 강제·override 불가, endpoint 일치, loopback 호스트, SQL 식별자 검증·역할 분리) 및 연결 후 `CURRENT_DATABASE()`/`CURRENT_USER` 이중 검증 후 단일 트랜잭션에서 `DROP SCHEMA public CASCADE`, `CREATE SCHEMA public AUTHORIZATION myweb_migrator`, `REVOKE ALL ON SCHEMA public FROM PUBLIC`, `GRANT USAGE ON SCHEMA public TO myweb_app`, `ALTER DEFAULT PRIVILEGES` 2종(테이블 SIUD, 시퀀스 USAGE/SELECT)을 실행하고 `alembic/env.py` `on_version_apply` hook으로 `alembic_version`의 앱/PUBLIC 권한을 자동 회수한다(실행 순서 고정: **reset → upgrade → check → current**)
- 테스트 DB 사전 프로비저닝 전제(메인 DB 승인 경계): non-super 2역할(`myweb_migrator`, `myweb_app`), `mywebtemplate_test`에 `GRANT CREATE ON DATABASE mywebtemplate_test TO myweb_migrator` 및 `myweb_app`은 `CONNECT`만 부여, git-ignored `backend/config.test.ini` (`chmod 600`)에 `[DATABASE]`(`myweb_app`)·`[DATABASE_MIGRATOR]`(`myweb_migrator`) 두 섹션 분리 구성
- `backend/lib/Database.py`, `backend/lib/Transaction.py`, `backend/service/DashboardService.py` async 전환(savepoint·named SQL bind·owner 필터 보존) 및 3개 파일 기존 `FASTAPI-BE-*` 위반(`DashboardService.py:111` `FASTAPI-BE-033` 포함) 해소
- `AuthService.py`, `Idempotency.py`, `SampleService.py`, `scripts/cli/seed_demo_user.py`의 런타임 `CREATE TABLE`/`ALTER TABLE` 전면 제거
- `backend/tests/conftest.py`: 픽스처 스키마 초기화/DDL은 `myweb_migrator` 연결로 분리하고, 테스트 대상 앱/서비스 연결은 DDL 권한이 제거된 `myweb_app`(SELECT/INSERT/UPDATE/DELETE + sequence USAGE만 허용)으로 검증 (테스트 DB `mywebtemplate_test` 및 role 생성은 승인된 테스트 DB 경계에서 수행)

## 6. 제외 범위

- live `mywebtemplate` 운영 DB 직접 변형 및 v1 stamp/diff 마이그레이션 리허설
- `T_BFF_SESSION`/`T_BFF_SESSION_REVOCATION` 테이블 (`BE-AUTH-005`의 `0003_bff_session_store` 담당; 런타임 상태 테이블은 `BE-AUTH-004`의 `0002_runtime_state_store` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `backend/pyproject.toml`, `backend/uv.lock`, `backend/ty-baseline.json` (v1 `backend/requirements.txt`는 `BE-PLATFORM-005`에서 퇴역 삭제)
- `backend/alembic.ini`
- `backend/alembic/**`
- `backend/db/**` (`metadata.py`, `target.py`, `reset_test_schema.py`)
- `backend/server.py`
- `backend/lib/Database.py`
- `backend/lib/Idempotency.py`
- `backend/lib/ServiceError.py`
- `backend/lib/Transaction.py`
- `backend/service/**`
- `backend/query/**`
- `backend/tests/conftest.py`, `backend/tests/db_support.py`, `backend/tests/test_alembic_db_guard.py`, `backend/tests/test_async_database_sqlite.py`, `backend/tests/test_database_migrator_role.py`, `backend/tests/test_reset_test_schema.py`, `backend/tests/test_transaction_connection_errors.py`
- `scripts/cli/seed_demo_user.py`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-PLATFORM-003.md`

## 10. 인터페이스

- `alembic upgrade head`
- `alembic check`
- `GET /readyz`

## 11. 데이터 / 상태 규칙

- 앱 런타임(`myweb_app`)은 DDL을 단 1건도 실행하지 않으며, 최소 권한 경계(`alembic_version` 권한 0[SELECT/INSERT/UPDATE/DELETE 전부 False], 앱 테이블 11개 DML 허용, 시퀀스 6개 USAGE/SELECT 허용, PUBLIC 권한 0)를 유지한다.
- Alembic 및 테스트 실행 시 `BACKEND_CONFIG=config.test.ini`와 공용 `ensureAllowedDatabaseTarget` 가드를 모든 `APP_ENV`(dev/test/prod/미지정/알 수 없는 값)에서 연결 전 강제한다(`MYWEB_ALLOW_NON_TEST_DB=1` 없는 non-`_test` 대상 연결 시도 0건).
- 테스트 DB 초기화는 `reset → upgrade → check → current` 순서를 고정하며, `alembic check`/`current`는 read-only로 유지한다.
- 서비스 트랜잭션은 단일 `AsyncConnection`/`AsyncSession`과 명시적 savepoint를 공유한다.

## 12. 완료 기준

- AC-01: 빈 테스트 PG 17(`mywebtemplate_test`)에서 `myweb_migrator`로 `alembic upgrade head`와 `alembic check`가 drift 0으로 통과하고, `T_TEST_TRANSACTION` 및 구 `backend/migrations/*.sql` 스키마가 `0001_v2_initial`에 누락 없이 통합되며, `alembic/env.py`가 연결 전 실제 대상으로 `ensureAllowedDatabaseTarget`를 호출해 모든 `APP_ENV`(dev/test/prod/미지정/알 수 없는 값) × 모든 DB 타입의 무승인 non-`_test` 대상을 연결 시도 0건으로 거부한다(`TC-BEASYNC-002` Alembic 절반 인계 완결). → TC-BEASYNC-003 ([시나리오](../../qa/QA-BE-PLATFORM-003.md#ac-01))
- AC-02: `AuthService`, `Idempotency`, `SampleService`, `scripts/cli/seed_demo_user.py` 등 런타임 코드에서 DDL 구문이 0건이며 `Database.py`/`Transaction.py`/`DashboardService.py` `rule_gate --changed` 0/0/0. → TC-BEASYNC-003 ([시나리오](../../qa/QA-BE-PLATFORM-003.md#ac-02))
- AC-03: `conftest.py` 픽스처 DDL이 `myweb_migrator`로 분리되고, DDL 권한이 제거된 `myweb_app` role로 `/readyz`, 가입, 로그인, 대시보드 조회, 트랜잭션 롤백/savepoint가 통과한다. → TC-BEASYNC-004 ([시나리오](../../qa/QA-BE-PLATFORM-003.md#ac-03))
- AC-04: 승인된 테스트 DB 통합 테스트(`BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest`)가 skip 0으로 통과한다. → TC-BEASYNC-004 ([시나리오](../../qa/QA-BE-PLATFORM-003.md#ac-04))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test uv run alembic check && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_database_core_safety.py tests/test_transaction.py tests/test_transaction_savepoint.py tests/test_transaction_commit_safety.py
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-PLATFORM-003.md` (TC-BEASYNC-003, TC-BEASYNC-004)
- Prove 기대: 빈 `mywebtemplate_test` `alembic upgrade head` + `alembic check` + `myweb_app` DDL 불가 role + PG 통합 테스트 skip 0.

## 14. 리뷰 중점

- async 드라이버(`asyncpg`) 전환 시 named bind 파라미터 구문 호환성
- `T_TEST_TRANSACTION` 및 구 `20260711`/`20260713` 컬럼·인덱스가 `0001_v2_initial`에 빠짐없이 포함되었는지
- `conftest.py`가 `myweb_app` 계정으로 DDL을 시도하지 않는지

## 15. 예외 / 에러 / 엣지 케이스

- savepoint 내부 예외 발생 시 외부 트랜잭션 오염 없이 안전 롤백
- DB 풀 고갈 또는 연결 단절 시 `/readyz`가 정확히 503 반환

## 16. 실행 계약

- 단계: Stage 2 (`V2-005`, queue order `5`)
- 소유 경계: 단일 `coder` 워커(테스트 DB role 생성/변형은 사용자 DB 승인 경계 확인 후 수행) → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-platform-003/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: `T_TEST_TRANSACTION`을 `0001_v2_initial`에 포함, `T_BFF_SESSION_REVOCATION`은 `BE-AUTH-005`의 `0002` 마이그레이션으로 소유 분리 확정.
- 2026-12-08: `BE-PLATFORM-002` Check R2 인계로 `alembic/env.py`의 `ensureAllowedDatabaseTarget` 전 `APP_ENV` 연결 전 가드 및 연결 시도 0건 command 증거를 AC-01에 명시 편입(`TC-BEASYNC-002` Alembic 절반 완결).
- 2026-12-08: `BE-PLATFORM-003` Check R1→R2→R3 **PASS**(`P0 0 / P1 0 / P2 3`, 영수증 `output/review/20261208-v2-005-be-platform-003-check-review.md`, `ready_for_prove` 동의). 기존 Sample 런타임이 참조하는 `T_SAMPLE_*` 4개 테이블을 `0001_v2_initial`에 포함해 런타임 DDL 0건과 Sample 테스트 호환을 동시에 충족하기로 확정(PROD 비노출·PII 차단은 `BE-AUTH-004` 소유). 가드된 `python -m db.reset_test_schema` 및 `alembic/env.py` `on_version_apply` `alembic_version` REVOKE hook을 정본 절차로 반영.
- 2026-12-08 (R3 해소 및 확정): ① **PG 17 전제 (`R-1`) 해소** — 사용자 지시로 호스트 PostgreSQL을 16.15 → **17.12 (`lc_messages=ko_KR.UTF-8`)** 단일 클러스터로 인플레이스 업그레이드(구 PG 16 클러스터·패키지 제거) 완료. PG 17 한국어 로케일에서 드러난 문자열 기반 UNIQUE 판별 결함 4곳을 `Database.isUniqueViolationError` (SQLSTATE `23505` / 드라이버 코드 우선)로 통합하고 R2 `P2-B` 테스트 3건을 보강해 승인 PG 17.12 `pytest` **737/737 (skip 0)** 및 R3 독립 Check PASS 달성. ② **라이브 DB PUBLIC `Tc` (`P2-A`) 확정** — 사용자 승인에 따라 Stage 4 Cutover(`TC-PROVE-004`) 직전에 `REVOKE CONNECT, TEMPORARY ON DATABASE mywebtemplate FROM PUBLIC` + 실제 운영 역할 명시 `GRANT` 적용(`FE-WEB-RELEASE-001` §17 기록). ③ **잠복 결함 (`P2-C`) 인계** — 기존 HEAD의 `AuthService.upsertTokenStateEntry` PG `25P02` 동시성 경로는 `BE-AUTH-004`에 인계.

- 2026-12-12: 스키마·Alembic·`alembic check`·zero runtime DDL 계약은 변경 없이 유지된다. 2026-12-12 전환은 HTTP 메서드·오류 투영에 한정되며 DB 스키마와 마이그레이션 `0001`–`0003`을 바꾸지 않는다(`FE-WEB-START-004`).

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-PLATFORM-003.md`
