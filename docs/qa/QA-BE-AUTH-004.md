---
schema_version: hwi.qa-scenario/v0
id: QA-BE-AUTH-004
unit_id: BE-AUTH-004
type: qa_scenario
domain: backend
name: QA Scenario for BE-AUTH-004
status: check_passed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-AUTH-004
  - BE-AUTH
  - COMMON-INDEX
---

# QA Scenario: BE-AUTH-004

- Unit: `docs/backend/units/BE-AUTH-004_signed-ip-redis-ratelimit-argon2-and-sample-pii-lockdown.md` · Stage 2 / `V2-006`
- [QA master](../ops/qa-master-test-cases.md) · TC-BEASYNC-005, TC-BEASYNC-006, TC-BEASYNC-007
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-006-AC-01-go-smoke-mixed | AC-01 | TC-BEASYNC-005 | go-smoke | mixed | AC-01: `0002_runtime_state_store` `alembic check` drift 0 및 `docs/contracts/hop-signature-v1-vectors.json` 공유 벡터가 BE에서 100% 통과하며, 2-worker 통합 테스트에서 PostgreSQL 17(`T_RATE_LIMIT`)을 통해 서로 다른 IP 독립, 동일 IP 워커 간 한도 공유, 동일 계정 IP 무관 한도 유지, 초과 시 `429 + Retry-After`. | PASS (Go+Check R2; PG 17.12 `0002` 순정 어휘 예외 0건·drift 0, 14 tables DML, 3/3 vectors, 2-worker 429, 다중 버킷 롤백·namespace 분리 검증) |
| <a id="ac-02"></a>V2-006-AC-02-go-smoke-mixed | AC-02 | TC-BEASYNC-005 | go-smoke | mixed | AC-02: 위조/재사용된 `X-MyWeb-Hop-*` 헤더는 `T_HOP_NONCE`로 403 거부, 비신뢰 peer XFF는 무시, DB 장애 시 `CommonRouter.py` `/readyz`와 인증 rate-limit 모두 메모리 우회 없이 `503` fail-closed 동작. | PASS (Go+Check R2; hop/replay 403, isolated nginx `nginx -t`+allowlist, nonce DB 장애 503·복구, PROD 기동 fail-fast, 설정 오류 코드 분리, pool/disconnect 503) |
| <a id="ac-03"></a>V2-006-AC-03-go-smoke-mixed | AC-03 | TC-BEASYNC-006 | go-smoke | mixed | AC-03: 신규 가입/비밀번호 변경/`scripts/cli/seed_demo_user.py` 시드(DML-only, `configuredDatabaseUrl` 가드 유지)가 Argon2id 해시(비ASCII UTF-8 포함)와 선행 완료된 PyJWT 토큰으로 발급·검증되며(`jose`/`redis` 계열 0·양쪽 `pip-audit --strict` exit 0), `RefreshGraceCache` PG `T_REFRESH_GRACE` 이관·refresh 원자적 claim(동시 2요청 → 회전 1회)·`P2-C`(`upsertTokenStateEntry` PG `25P02` 해소)·실행 모드 일원화 및 `AuthService.py`/`Auth.py`/`AuthRouter.py` `rule_gate --changed` 0/0/0을 통과한다. | PASS (Go+Check R2; Argon2id/PyJWT, 손상 해시 4종 401/429, 양쪽 Py `pip-audit` 0, `Barrier`+`PG_BLOCKING_PIDS` 단일 회전·JWT 바이트 일치, `25P02` 해소, changed gate 0/0/0, PG pytest 739/739) |
| <a id="ac-04"></a>V2-006-AC-04-go-smoke-mixed | AC-04 | TC-BEASYNC-006 | go-smoke | mixed | AC-04: 멱등성 중복 요청·동시 요청이 PostgreSQL `T_REQUEST_IDEMPOTENCY`로 단일 업무 쓰기만 확정한다. | PASS (Go+Check R2; PG concurrent single-write & rollback verified) |
| <a id="ac-05"></a>V2-006-AC-05-go-smoke-api | AC-05 | TC-BEASYNC-007 | go-smoke | api | AC-05: `APP_ENV=prod`에서 sample router가 비등록되며, sample ON이어도 공개 GET에 실데이터 `adminEmail`과 `ensureBootstrap()`/쓰기가 차단된다. | PASS (Go+Check R2 Backend; default 404, opt-in static fixture 0 DB/PII/writes) |
| BE-AUTH-004-PROVE-1 | 위 AC 전체 | TC-BEASYNC-005, TC-BEASYNC-006, TC-BEASYNC-007 | full-run | api | 실제 PostgreSQL 17(`mywebtemplate_test`, `myweb_app` DDL 불가) 단일 스토어에서 `0002_runtime_state_store`·Hop Signature v1·2-worker rate-limit·`/readyz` DB fail-closed·멱등성·Argon2id·PyJWT·Sample PII 차단 PASS. (Prove 전 `BE-PLATFORM-004`로 인계된 R2 `P2-2`/`P2-3` 해소 및 `MYWEB_STATE_TAG_SECRET`·hop 키 주입 필요) | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEASYNC-005 | P0 | PY | mixed | 승인된 PostgreSQL 17 `mywebtemplate_test`(`0002_runtime_state_store`), backend 2 workers, 공유 Hop 벡터·격리 proxy | `alembic check` drift 0, 외부 예약 헤더(`X-MyWeb-*`) 비전달, 공유 벡터·프록시 신뢰 경계·`T_HOP_NONCE` 재사용 403, `T_RATE_LIMIT` IP/계정별 한도와 워커 간 공유(원시 IP 비저장 HMAC 태그), 격리 DB 풀 고갈/단절 중 `/readyz`·auth `503` fail-closed 및 복구를 비교한다. | 유효 벡터 100%, 무효/재사용 서명 403, 429 + Retry-After, DB 장애 503 fail-closed, 외부 예약값 전달/메모리 우회 0. | Alembic·격리 proxy·두 워커·DB 장애/복구 기록 |
| TC-BEASYNC-006 | P0 | PY | mixed | 승인된 PostgreSQL 17 `mywebtemplate_test` | 비ASCII 가입/변경, v2 seed 계정의 실제 로그인으로 Argon2id·PyJWT를 확인하고 `T_REFRESH_GRACE` 공유 grace·refresh 동시 2요청 단일 회전·`P2-C` 25P02 해소·동시 멱등 요청 readback 및 `AuthService`/`Auth`/`AuthRouter` changed gate를 검사한다. | seed 로그인 성공, 단일 쓰기/회전, gate 0/0. | 해시 방식만·로그인 상태·쓰기 수·gate |
| TC-BEASYNC-007 | P0 | PY | api | config.test.ini + APP_ENV=prod, 합성 sample 행·승인된 테스트 DB | 격리 환경에서 sample 미등록과 명시적 ON의 GET/쓰기·BFF/직접 응답 및 DB 전후를 대조한다. | 기본 404, ON에도 adminEmail 등 실데이터·ensureBootstrap·쓰기 0. Backend 독립 방어 시험이며 Showcase는 모든 APP_ENV에서 이 API를 호출하지 않는다. | 상태·마스킹된 키·변경 건수 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_request_trust.py tests/test_auth_router_hardening.py tests/test_sample_public_api.py tests/test_idempotency.py
```

- Go 증거: `output/go-check/be-auth-004/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
