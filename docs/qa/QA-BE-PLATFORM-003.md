---
schema_version: hwi.qa-scenario/v0
id: QA-BE-PLATFORM-003
unit_id: BE-PLATFORM-003
type: qa_scenario
domain: backend
name: QA Scenario for BE-PLATFORM-003
status: check_passed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-PLATFORM-003
  - BE-PLATFORM
  - COMMON-INDEX
---

# QA Scenario: BE-PLATFORM-003

- Unit: `docs/backend/units/BE-PLATFORM-003_sqlalchemy-async-alembic-and-zero-runtime-ddl.md` · Stage 2 / `V2-005`
- [QA master](../ops/qa-master-test-cases.md) · TC-BEASYNC-003, TC-BEASYNC-004
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test, Redis db 1(도입 이후). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-005-AC-01-go-smoke-db | AC-01 | TC-BEASYNC-003 | go-smoke | db | AC-01: 빈 테스트 PG 17(`mywebtemplate_test`)에서 `myweb_migrator`로 `reset → upgrade → check → current`가 drift 0으로 통과하고, `T_TEST_TRANSACTION` 및 구 `backend/migrations/*.sql` 스키마가 `0001_v2_initial`에 누락 없이 통합되며, `alembic/env.py`가 모든 `APP_ENV` × 모든 DB 타입에서 무승인 non-`_test` 대상을 연결 시도 0건으로 거부한다(`TC-BEASYNC-002` Alembic 절반 인계 완결). **(Go-smoke 실측: 실제 PostgreSQL 17.12 `ko_KR.UTF-8` 통과, `R-1` 해소; 증거 `output/go-check/be-platform-003/alembic-upgrade-check.log`, `alembic-db-guard.log`)** | PASS |
| <a id="ac-02"></a>V2-005-AC-02-go-smoke-db | AC-02 | TC-BEASYNC-003 | go-smoke | db | AC-02: `AuthService`, `Idempotency`, `SampleService`, `scripts/cli/seed_demo_user.py` 등 런타임 코드에서 DDL 구문이 0건이며 `Database.py`/`Transaction.py`/`DashboardService.py` `rule_gate --changed` 0/0/0. **(증거 `output/go-check/be-platform-003/ddl-audit.log`, `rule-gate-changed.log`, `rule-gate-backend-all-delta.log`)** | PASS |
| <a id="ac-03"></a>V2-005-AC-03-go-smoke-db | AC-03 | TC-BEASYNC-004 | go-smoke | db | AC-03: `conftest.py` 픽스처 DDL이 `myweb_migrator`로 분리되고, DDL 권한이 제거된 `myweb_app` role(`alembic_version` 권한 0, 앱 테이블 11개 DML, 시퀀스 6개 USAGE/SELECT)로 `/readyz`, 가입, 로그인, 대시보드 조회, 트랜잭션 롤백/savepoint가 통과한다. **(증거 `output/go-check/be-platform-003/role-privilege-probe.log`)** | PASS |
| <a id="ac-04"></a>V2-005-AC-04-go-smoke-db | AC-04 | TC-BEASYNC-004 | go-smoke | db | AC-04: 승인된 테스트 DB 통합 테스트(`BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest`)가 skip 0으로 통과한다(PostgreSQL 17.12: **737 passed / 0 skipped / 0 warnings**). **(증거 `output/go-check/be-platform-003/pytest-pg-approved.log`, `pytest-safe.log`)** | PASS |
| BE-PLATFORM-003-PROVE-1 | 위 AC 전체 | TC-BEASYNC-003, TC-BEASYNC-004 | full-run | db | 빈 `mywebtemplate_test` (PG 17.12) `reset → alembic upgrade head → alembic check → alembic current` + `myweb_app` DDL 불가·`alembic_version` 권한 0 role + PG 통합 테스트 skip 0. **(라이브 DB `P2-A` 하드닝은 Stage 4 Cutover 직전 적용 확정)** | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEASYNC-003 | P0 | PY | db | 승인된 빈 mywebtemplate_test PG17, myweb_migrator | 0001_v2_initial과 구 SQL/T_TEST_TRANSACTION 포함 여부, upgrade head·alembic check, 서비스·시드 런타임 DDL 및 Database/Transaction/DashboardService changed gate를 확인한다. | schema drift·런타임 DDL·해당 gate 위반 0. | Alembic·DDL 감사·gate 결과 |
| TC-BEASYNC-004 | P0 | PY | db | 승인된 mywebtemplate_test, DDL 없는 myweb_app | fixture DDL을 migrator로 분리하고 app role로 ready/signup/login/list/savepoint·rollback, mutation-approved PG pytest를 실행한다. | DDL 권한 없이 동작, PG 수집>0·skip 0·실패 0. | 권한·트랜잭션 readback·pytest 수치 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test uv run alembic check && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_database_core_safety.py tests/test_transaction.py tests/test_transaction_savepoint.py tests/test_transaction_commit_safety.py
```

- Go 증거: `output/go-check/be-platform-003/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
