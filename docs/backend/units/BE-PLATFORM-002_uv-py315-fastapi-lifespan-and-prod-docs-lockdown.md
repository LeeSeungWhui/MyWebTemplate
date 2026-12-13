---
id: BE-PLATFORM-002
type: unit
domain: backend
name: Backend uv/Python 3.15, FastAPI/Starlette Patch, Lifespan, Test-DB Guard & PROD Docs Lockdown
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
  - backend/.python-version
  - backend/ty-baseline.json
  - backend/server.py
  - backend/run.py
  - backend/run.sh
  - backend/config.test.ini
  - backend/lib/Config.py
  - backend/lib/UserAccessLog.py
  - backend/lib/Middleware.py
  - backend/lib/Auth.py
  - backend/lib/RefreshGraceCache.py
  - backend/service/AuthService.py
  - backend/tests/test_operational_hardening.py
  - backend/tests/test_middleware_hardening.py
  - backend/tests/test_auth_core.py
  - backend/tests/test_observability.py
entrypoints:
  - /healthz
  - /readyz
interfaces:
  - GET /healthz
  - GET /readyz
verification:
  - docs/qa/QA-BE-PLATFORM-002.md
  - TC-BEASYNC-001, TC-BEASYNC-002
links:
  - BE-PLATFORM
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-PLATFORM-002: Backend uv/Python 3.15, FastAPI/Starlette Patch, Lifespan, Test-DB Guard & PROD Docs Lockdown

## 1. 목적

`backend/`를 `uv` + Python 3.15(CI 3.14 매트릭스) 단일 프로젝트로 전환하고, FastAPI/Starlette 최신 보안 패치·`lifespan` 전환(`add_event_handler`/`on_event` 제거)·`APP_ENV=prod` 문서 비공개·`APP_ENV=test` `_test` DB 이름 가드·`127.0.0.1` loopback 기본 바인드 및 담당 파일(`server.py`, `UserAccessLog.py`, `Middleware.py`) 기존 룰게이트 위반 11건 해소를 완료한다.

## 2. 사용자 시나리오 한 줄 요약

개발자와 CI가 `uv sync --locked`로 Python 3.14/3.15 환경을 동일하게 재현하고, `APP_ENV=prod`에서는 OpenAPI/Swagger가 404 비공개되며, `APP_ENV=test`에서는 `_test`가 아닌 DB 연결이 즉시 거부되고 `lifespan` 기동/종료와 `/healthz`/`/readyz`가 정상 동작한다.

## 3. 현재 상태

`backend/requirements.txt` 기반 FastAPI 0.136.3 / Starlette 0.50.0, `add_event_handler`(`server.py:415-416`), `run.py:35` `0.0.0.0` 바인드, `Config.py:103` live DB 기본값, `server.py`/`UserAccessLog.py`/`Middleware.py` 룰게이트 위반 11건이 존재한다.

## 4. 목표 상태

`backend/{pyproject.toml,uv.lock,.python-version}`, 최신 보안 패치 FastAPI/Starlette, `lifespan`, `APP_ENV=prod` 문서 비공개, `APP_ENV=test` non-`_test` DB 거부 가드, `127.0.0.1` 기본 바인드, 담당 파일 11건 해소(`--changed` 0/0/0).

## 5. 포함 범위

- `backend/pyproject.toml`, `backend/uv.lock`, `backend/.python-version`(3.15, `requires-python = '>=3.14,<3.16'`)
- FastAPI/Starlette 최신 보안 패치 업그레이드 및 `server.py` `lifespan` 전환(`add_event_handler` / `@app.on_event` 0건)
- `APP_ENV=prod` (또는 `ENV=prod`, INI `runtime=PROD`, 미지정/미인식 시 fail-closed 비공개 정책: `APP_ENV`·`ENV`·INI `runtime` 중 선언된 값이 하나라도 `dev`/`test`/`ci`가 아니거나 전부 미지정이면 비공개)에서 `docs_url=None`, `redoc_url=None`, `openapi_url=None` 강제
- `backend/lib/Config.py` & `backend/run.py`: **모든 `APP_ENV`**에서 DB 이름이 `_test`로 끝나지 않으면 `MYWEB_ALLOW_NON_TEST_DB=1` 명시 승인 env 없이 기동·Alembic 즉시 거부 공용 가드(`ensureAllowedDatabaseTarget`, 실제 Alembic `env.py` 호출 연결은 `BE-PLATFORM-003` 인계; Stage 1–3의 `APP_ENV=prod` 테스트는 반드시 `BACKEND_CONFIG=config.test.ini` 사용), 개발 실행 기본 호스트 `127.0.0.1` loopback 고정(`0.0.0.0` 제거), `backend/config.test.ini` `[SERVER] port = 4101` 고정
- `ruff`, `ty`, 보조 `mypy` 설정 및 `server.py`(3건), `backend/lib/UserAccessLog.py`(5건), `backend/lib/Middleware.py`(3건) 기존 `FASTAPI-BE-*` 위반 11건 해소
- **[2026-12-08 사용자 승인 범위 확장]** 패치 버전이 없는 구 v1 `python-jose`/`ecdsa` 취약점(`PYSEC-2026-4298`, `PYSEC-2026-1325`) 해소를 위해 `PyJWT 2.15.1`로 선제 교체(`python-jose`/`ecdsa`/`rsa`/`pyasn1` 완전 제거), `backend/lib/Auth.py`(1건) 및 `backend/service/AuthService.py`(5건) 기존 위반 6건 선제 해소(총 17건 해소: BE `--all` 26→9건), `revokedRefreshJtiStore` 제거(`T_TOKEN` 단일 정본) 및 `RefreshGraceCache` lifespan 소유 이관(단일 워커 10초/5,000개 상한; Redis 이관 및 동시 refresh 원자적 claim은 `BE-AUTH-004` 인계)

## 6. 제외 범위

- SQLAlchemy async/Alembic 전환(`alembic/env.py` 실제 가드 연결 포함) 및 `Database.py`/`Transaction.py`/`DashboardService.py` 위반 해소 (`BE-PLATFORM-003` 담당)
- Redis rate-limit/Argon2id/Hop Signature v1/Sample PII 차단/`RefreshGraceCache` Redis 이관·동시 refresh 원자적 claim/`AuthRouter.py` 위반 해소 (`BE-AUTH-004` 담당; `PyJWT` 및 `Auth.py`/`AuthService.py` 6건 위반은 본 Unit에서 선행 완료)
- DTO 전면 전환, OpenAPI `/servers` 재생성 및 `SampleRouter.py`/`DashboardRouter.py` 위반 해소 → BE `--all` 0/0/0 최종 달성 (`BE-PLATFORM-004` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `backend/pyproject.toml`
- `backend/uv.lock`
- `backend/.python-version`
- `backend/server.py`
- `backend/run.py`
- `backend/config.test.ini`
- `backend/lib/Config.py`
- `backend/lib/UserAccessLog.py`
- `backend/lib/Middleware.py`
- `backend/tests/test_operational_hardening.py`
- `backend/tests/test_middleware_hardening.py`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-PLATFORM-002.md`

## 10. 인터페이스

- `GET /healthz`
- `GET /readyz`

## 11. 데이터 / 상태 규칙

- 단일 `uv.lock`으로 Python 3.14와 3.15 모두 동기화 가능해야 한다.
- `APP_ENV=prod`에서 `/docs`, `/redoc`, `/openapi.json`은 404를 반환한다.
- `APP_ENV=test`에서 DB 이름이 `_test`로 끝나지 않으면 프로세스 기동을 즉시 거부해 live `mywebtemplate` DB 오접속을 차단한다.

## 12. 완료 기준

- AC-01: Python 3.15 및 3.14에서 `uv sync --locked`와 `pip check`/취약점 검사가 통과한다. → TC-BEASYNC-001 ([시나리오](../../qa/QA-BE-PLATFORM-002.md#ac-01))
- AC-02: `server.py`에서 `add_event_handler`와 `@app.on_event`가 0건이고 `lifespan`으로 `/healthz`, `/readyz`, 정상 shutdown이 통과하며, `backend/config.test.ini` `[SERVER] port = 4101`이고 `MYWEB_ALLOW_NON_TEST_DB=1` 없는 non-`_test` DB 연결이 모든 `APP_ENV`에서 거부된다. → TC-BEASYNC-002 ([시나리오](../../qa/QA-BE-PLATFORM-002.md#ac-02))
- AC-03: `APP_ENV=prod` 설정에서 `/docs`, `/redoc`, `/openapi.json`이 비공개(404)임이 회귀 테스트로 검증된다. → TC-BEASYNC-002 ([시나리오](../../qa/QA-BE-PLATFORM-002.md#ac-03))
- AC-04: `ruff`, `ty`, `pytest`(safe) 및 `hwi-rule-gate --changed --fail-on-warn`이 0/0/0으로 통과하고, 담당 파일(`server.py`, `UserAccessLog.py`, `Middleware.py`)의 기존 위반 11건이 모두 해소된다. → TC-BEASYNC-001 ([시나리오](../../qa/QA-BE-PLATFORM-002.md#ac-04))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && cd backend && uv sync --locked && uv run ruff check . && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_operational_hardening.py tests/test_middleware_hardening.py && cd .. && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-PLATFORM-002.md` (TC-BEASYNC-001, TC-BEASYNC-002)
- Prove 기대: Python 3.14/3.15 매트릭스 동기화, `APP_ENV=prod` 문서 비공개, test DB 가드, 담당 파일 룰게이트 0/0/0.

## 14. 리뷰 중점

- Stage 1 PoC 게이트(`poc-gate-verdict.json` `all_passed: true`) 선행 통과 확인
- `add_event_handler` / `@app.on_event` 0건 및 `APP_ENV=test` `_test` DB 가드 동작 확인
- `server.py`, `UserAccessLog.py`, `Middleware.py` 11건 위반을 suppression 없이 실제 수정했는지

## 15. 예외 / 에러 / 엣지 케이스

- `BACKEND_CONFIG` 미지정 + `APP_ENV=test` 조합 시 live `config.ini`(`mywebtemplate`)가 자동 선택되어도 `_test` 가드가 즉시 차단
- 종료 시그널에서 lifespan cleanup 누락으로 리소스 누수가 발생하지 않도록 보장

## 16. 실행 계약

- 단계: Stage 2 (`V2-004`, queue order `4`)
- 소유 경계: 하드 선행: `output/go-check/fe-web-start-003/poc-gate-verdict.json` (`all_passed: true`) 확인 필수. 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-platform-002/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: 기본 Python 3.15 + CI 3.14 매트릭스(`requires-python >=3.14,<3.16`), `UserAccessLog.py`/`Middleware.py` 소유 편입 및 `_test` DB 가드 확정.
- 2026-12-08: Check R1에서 `python-jose`/`ecdsa` 무패치 취약점(`PYSEC-2026-4298`, `PYSEC-2026-1325`) 확인 후 사용자 명시 승인으로 `PyJWT 2.15.1` 선제 교체 및 `Auth.py`/`AuthService.py` 6건 위반 해소(`RefreshGraceCache` lifespan 소유 이관 포함)를 본 Unit에 편입해 양쪽 Python `pip-audit --strict` 0건 달성. Check R2 (`079f7363-ddd7-44a6-96e3-51a1b99fc91e`) PASS (`P0 0 / P1 0 / P2 7`), `TC-BEASYNC-002` Alembic 절반은 `BE-PLATFORM-003` AC에 명시 인계, 동시 refresh 원자적 claim·`RefreshGraceCache` Redis 이관·실행 모드 일원화는 `BE-AUTH-004` AC에 명시 인계. 영수증: `output/review/20261208-v2-004-be-platform-002-check-review.md`.

- 2026-12-12: 규칙 정본이 `tanstack-start-rule-preset`(FE) + `fastapi-backend-rule-preset` + `db-naming-rule-preset` 3-preset으로 갱신됐다. 공개 CORS 허용 메서드는 실제 업무 operation에 맞춰 `GET`/`POST`로 좁혀진다(`FE-WEB-START-004` Batch 2). lifespan·PROD docs/redoc/openapi 비공개·loopback 바인드 계약은 변경 없다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-PLATFORM-002.md`
