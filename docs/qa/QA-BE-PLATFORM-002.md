---
schema_version: hwi.qa-scenario/v0
id: QA-BE-PLATFORM-002
unit_id: BE-PLATFORM-002
type: qa_scenario
domain: backend
name: QA Scenario for BE-PLATFORM-002
status: check_passed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-PLATFORM-002
  - BE-PLATFORM
  - COMMON-INDEX
---

# QA Scenario: BE-PLATFORM-002

- Unit: `docs/backend/units/BE-PLATFORM-002_uv-py315-fastapi-lifespan-and-prod-docs-lockdown.md` · Stage 2 / `V2-004`
- [QA master](../ops/qa-master-test-cases.md) · TC-BEASYNC-001, TC-BEASYNC-002
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test, Redis db 1(도입 이후). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-004-AC-01-go-smoke-command | AC-01 | TC-BEASYNC-001 | go-smoke | command | AC-01: Python 3.15 및 3.14에서 `uv sync --locked`와 `pip check`/취약점 검사가 통과한다. | PASS |
| <a id="ac-02"></a>V2-004-AC-02-go-smoke-mixed | AC-02 | TC-BEASYNC-002 | go-smoke | mixed | AC-02: `server.py`에서 `add_event_handler`와 `@app.on_event`가 0건이고 `lifespan`으로 `/healthz`, `/readyz`, 정상 shutdown이 통과하며, `backend/config.test.ini` `[SERVER] port = 4101`이고 `MYWEB_ALLOW_NON_TEST_DB=1` 없는 non-`_test` DB 연결이 모든 `APP_ENV`에서 거부된다. (startup + 공용 가드 `ensureAllowedDatabaseTarget` 완료; `alembic/env.py` 실연결 검증은 `BE-PLATFORM-003` 인계) | PASS |
| <a id="ac-03"></a>V2-004-AC-03-go-smoke-mixed | AC-03 | TC-BEASYNC-002 | go-smoke | mixed | AC-03: `APP_ENV=prod` 설정에서 `/docs`, `/redoc`, `/openapi.json`이 비공개(404)임이 회귀 테스트로 검증된다. | PASS |
| <a id="ac-04"></a>V2-004-AC-04-go-smoke-command | AC-04 | TC-BEASYNC-001 | go-smoke | command | AC-04: `ruff`, `ty`, `pytest`(safe) 및 `hwi-rule-gate --changed --fail-on-warn`이 0/0/0으로 통과하고, 담당 파일(`server.py`, `UserAccessLog.py`, `Middleware.py`, 승인 추가 `Auth.py`/`AuthService.py`)의 기존 위반 17건이 모두 해소된다. | PASS |
| BE-PLATFORM-002-PROVE-1 | 위 AC 전체 | TC-BEASYNC-001, TC-BEASYNC-002 | full-run | api | Python 3.14/3.15 매트릭스 동기화, `APP_ENV=prod` 문서 비공개, test DB 가드(Alembic 절반은 `BE-PLATFORM-003` 연동 후 Prove에서 합산 검증), 담당 파일 룰게이트 0/0/0. | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEASYNC-001 | P0 | PY | command | Python 3.14/3.15, uv, config.test.ini | 단일 lock 양쪽 uv sync --locked, 패키지 무결성/취약점·ruff·ty·safe pytest, 담당 server/UserAccessLog/Middleware gate를 실행한다. | 두 런타임 설치 가능, 11개 기존 위반 해소, lint/type/changed gate 0/0. | 버전·패키지·테스트·gate 로그 |
| TC-BEASYNC-002 | P0 | PY | mixed | 모든 모드에 BACKEND_CONFIG=config.test.ini; 운영 연결 금지 | lifespan·shutdown, /healthz·/readyz, port=4101, APP_ENV=prod의 /docs·/redoc·/openapi.json을 확인한다. 지원하는 모든 APP_ENV에서 startup과 Alembic 양쪽에 non-_test 이름을 승인 env 없이 주고 연결 전에 거부되는지 확인한다. | 구 이벤트 API 0, 정상 lifecycle·격리 바인드, PROD 문서 404, 두 진입점 모두 연결 시도 0. | API 상태표·lifecycle 및 Alembic command·연결시도 건수 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && cd backend && uv sync --locked && uv run ruff check . && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_operational_hardening.py tests/test_middleware_hardening.py && cd .. && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn
```

- Go 증거: `output/go-check/be-platform-002/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
