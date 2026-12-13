---
id: BE-AUTH-005
type: unit
domain: backend
name: Private Loopback BffSessionStore Listener (4102/4002), 4002 Rate-Limit & Raw Cookie 410 Retirement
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
  - backend/alembic/versions/0003_bff_session_store.py
  - backend/db/metadata.py
  - backend/dto/Auth.py
  - backend/dto/BffSession.py
  - backend/internal/session_router.py
  - backend/lib/BffSessionStore.py
  - backend/lib/Config.py
  - backend/lib/Database.py
  - backend/lib/JsonPayloadRoute.py
  - backend/lib/RefreshGraceCache.py
  - backend/lib/RequestTrust.py
  - backend/lib/Transaction.py
  - backend/pyproject.toml
  - backend/query/bffSession.sql
  - backend/router/AuthRouter.py
  - backend/server.py
  - backend/service/AuthService.py
  - backend/tests/**
  - backend/uv.lock
  - docs/contracts/api-v1.openapi.json
  - frontend-web/apps/web/src/lib/api/generated/**
  - frontend-web/apps/web/src/routes/login/-view.tsx
entrypoints:
  - 'INTERNAL http://127.0.0.1:4102/internal/bff-session/* (prod: 4002)'
interfaces:
  - INTERNAL POST /internal/bff-session/login
  - INTERNAL POST /internal/bff-session/authorize
  - INTERNAL POST /internal/bff-session/logout
  - INTERNAL POST /internal/bff-session/revoke-all
  - POST /api/v1/auth/login -> 410 Gone (AUTH_410_WEB_COOKIE_RETIRED)
verification:
  - docs/qa/QA-BE-AUTH-005.md
  - TC-BFFSID-001, TC-BFFSID-002
links:
  - BE-AUTH
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-AUTH-005: Private Loopback BffSessionStore Listener (4102/4002), 4002 Rate-Limit & Raw Cookie 410 Retirement

## 1. 목적

`TSTART-FE-048`을 준수하면서 `__Host-sid` opaque 세션 모델을 구현하기 위해, 공개 API(`backend/router/`, 4101/4001)와 물리적으로 분리된 비공개 loopback 리스너(`backend/internal/session_router.py`, 4102 dev / 4002 prod)와 PostgreSQL 17 단일 스토어 기반 `0003_bff_session_store`(`T_BFF_SESSION`, `T_BFF_SESSION_REVOCATION`) 마이그레이션을 구축하고, 4102 로그인에서도 Hop Signature v1(`aud='bff-session'`)·PostgreSQL `429` rate-limit을 강제하며 공개 Web raw 쿠키 엔드포인트를 `410 Gone`으로 폐쇄한다.

## 2. 사용자 시나리오 한 줄 요약

TanStack Start BFF가 내부 전용 포트(4102/4002)에 `aud='bff-session'` Hop Signature v1을 붙여 로그인·인가·단일 비행 refresh·로그아웃·전체 세션 폐기를 요청하면, Backend가 PostgreSQL 17 단일 스토어로 IP+계정 rate-limit(`429`), AEAD 암호문 세션(`T_BFF_SESSION`), 영속 revocation ledger(`T_BFF_SESSION_REVOCATION`)를 단일 DB 트랜잭션으로 원자적 관리하며 공개 포트(4101/4001)와 OpenAPI에는 전혀 노출되지 않는다.

## 3. 현재 상태

웹 세션이 공개 `/api/v1/auth/login`·`/refresh`·`/logout`에서 raw access/refresh 쿠키를 직접 발급/처리하는 v1 방식이며, `backend/server.py:455-463`이 `backend/router/` 하위 모든 모듈을 자동 등록한다.

## 4. 목표 상태

`backend/internal/session_router.py`(자동 등록 제외, 4102/4002 loopback 전용), `0003_bff_session_store` 마이그레이션(`T_BFF_SESSION`, `T_BFF_SESSION_REVOCATION`), `aud='bff-session'` Hop Signature v1 + PostgreSQL IP/계정 `429` rate-limit, CSPRNG ≥32B SID, PostgreSQL AEAD 암호문 토큰(`MYWEB_SESSION_AEAD_KEY`), single-flight refresh 회전(`SELECT ... FOR UPDATE` + generation CAS), 공개 Web 쿠키 엔드포인트 `/api/v1/auth/{login,refresh,logout}` `410 Gone`(`AUTH_410_WEB_COOKIE_RETIRED`).

## 5. 포함 범위

- `backend/alembic/versions/0003_bff_session_store.py` (`down_revision = "0002_runtime_state_store"`) 및 `backend/db/metadata.py`에 순정 `DB-NAME-001`~`010` 어휘로 `T_BFF_SESSION` (`SESSION_ID` PK, `USER_ID`, `FAMILY_ID`, `GENERATION_CNT`, `CIPHERTEXT_TXT`, `AEAD_KEY_ID`, `IDLE_EXPIRE_DT`, `EXPIRE_DT`, `INSERT_DT`, `UPDATE_DT`)과 `T_BFF_SESSION_REVOCATION` (`SCOPE_CD`, `TARGET_ID` PK, `REASON_CD`, `USER_ID`, `EXPIRE_DT`, `INSERT_DT`) 테이블 추가 (`test_database_migrator_role.py` 앱 테이블 수 14→16 갱신)
- `backend/lib/BffSessionStore.py` 및 `backend/internal/session_router.py` (별도 내부 ASGI app, dev `127.0.0.1:4102` / prod `127.0.0.1:4002` loopback 전용 바인드; `backend/router/` 자동등록 경로에서 물리적 분리)
- `backend/lib/RequestTrust.py` & `backend/lib/RateLimit.py` 연동: 내부 리스너 모든 요청에 `aud='bff-session'` Hop Signature v1 필수 검증(실패 403), `/internal/bff-session/login`에서 서명된 클라이언트 IP + 계정 기준 PostgreSQL `T_RATE_LIMIT` 원자적 예약 및 `429 + Retry-After` 강제
- 세션 생성(CSPRNG ≥32B SID, `SID_HASH` HMAC 태그 저장, 일반 idle 30m/절대 8h, remember idle 24h/절대 7d), AEAD 분리 키(`MYWEB_SESSION_AEAD_KID`/`MYWEB_SESSION_AEAD_KEY`) 암호화 저장(`T_BFF_SESSION`, 평문 토큰 0)
- `authorize` 호출 시 짧은 access Bearer만 메모리 반환(refresh 외부 반출 금지), 만료 시 PG 행 잠금/single-flight + generation CAS(`WHERE GENERATION = :expected`) + 영속 refresh 소비 기록(비정상 재사용 시 family 폐기), 단일 logout(단일 DB 트랜잭션에서 영속 폐기 + `T_BFF_SESSION` 삭제 → `204`), 전체 무효화(`AUTH_VERSION` 증가 + 해당 사용자 `T_BFF_SESSION` 삭제 + revocation 기록 원자 확정), DB 장애 `503 + no-store`
- 공개 Web 쿠키 엔드포인트 `POST /api/v1/auth/login`, `/api/v1/auth/refresh`, `/api/v1/auth/logout`를 일괄 **`410 Gone`**(`code: AUTH_410_WEB_COOKIE_RETIRED`)으로 폐쇄(App JSON `/api/v1/auth/app/{login,refresh,logout}` 계약은 보존; Stage 1 PoC 흐름은 `FE-WEB-START-003`에서 이미 클로즈되었고 바로 다음 순서 `FE-WEB-AUTH-004`가 `__Host-sid`로 전환)
- 기존 테스트 이관(`backend/tests/test_auth.py`, `test_auth_router_hardening.py`, `test_observability.py` 등 `/api/v1/auth/{login,refresh,logout}` 참조 69건): 410 폐쇄 회귀 테스트 추가 및 나머지 인증 흐름 테스트를 `/api/v1/auth/app/*` 또는 4102 `/internal/bff-session/*` 흐름으로 이관해 전체 safe pytest 0 fail 달성

## 6. 제외 범위

- Frontend Start 측 `__Host-sid` 어댑터 전환 및 `webCookieAuth.server.ts` 삭제 (`FE-WEB-AUTH-004` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `backend/lib/BffSessionStore.py`
- `backend/lib/RequestTrust.py`
- `backend/lib/RateLimit.py`
- `backend/internal/session_router.py`
- `backend/router/AuthRouter.py`
- `backend/server.py`
- `backend/db/metadata.py`
- `backend/alembic/versions/**`
- `backend/tests/**`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-AUTH-005.md`

## 10. 인터페이스

- `INTERNAL POST /internal/bff-session/login`
- `INTERNAL POST /internal/bff-session/authorize`
- `INTERNAL POST /internal/bff-session/logout`
- `INTERNAL POST /internal/bff-session/revoke-all`
- `POST /api/v1/auth/login -> 410 Gone (AUTH_410_WEB_COOKIE_RETIRED)`

## 11. 데이터 / 상태 규칙

- 내부 세션 라우터는 `backend/internal/`에 두어 `backend/router/` 자동 등록에서 원천 배제하며, 공개 ASGI(4101/4001)·nginx·OpenAPI 스키마에 절대 노출하지 않는다.
- 내부 리스너는 `aud='bff-session'` Hop Signature v1 없는 요청을 예외 없이 403으로 거부한다.
- DB(PostgreSQL 17) 장애 시 v1 쿠키 폴백이나 인메모리 우회 없이 `503 + Cache-Control: no-store`로 fail-closed 응답한다.

## 12. 완료 기준

- AC-01: 공개 API 포트(4101) 및 OpenAPI 스키마에서 `/internal/bff-session/*`가 404/미노출이고, 공개 `/api/v1/auth/{login,refresh,logout}`가 `410 Gone` (`AUTH_410_WEB_COOKIE_RETIRED`)을 반환하며 App JSON `/api/v1/auth/app/*`는 정상 유지된다. → TC-BFFSID-001 ([시나리오](../../qa/QA-BE-AUTH-005.md#ac-01))
- AC-02: 내부 리스너(4102)가 `aud='bff-session'` Hop Signature v1을 검증(위조/누락 403)하고 `/internal/bff-session/login`에서 서명 IP + 계정 기준 PostgreSQL `T_RATE_LIMIT` rate-limit(`429 + Retry-After`)을 강제한다. → TC-BFFSID-001 ([시나리오](../../qa/QA-BE-AUTH-005.md#ac-02))
- AC-03: PostgreSQL `T_BFF_SESSION` 저장값이 `MYWEB_SESSION_AEAD_KEY` AEAD 암호문이며 평문 JWT가 포함되지 않고, 2-worker 동시 만료 요청에서 single-flight 회전 1회(내부 BFF 세션 및 App JSON `/api/v1/auth/app/refresh` 경로 포함, 내부 리스너 refresh/revoke 호출 시 grace store 명시 주입) 및 폐기 refresh 재사용 시 family 무효화가 통과한다. → TC-BFFSID-001, TC-BFFSID-002 ([시나리오](../../qa/QA-BE-AUTH-005.md#ac-03))
- AC-04: `0003_bff_session_store` `alembic check` 0 drift, 단일 logout, 비밀번호 변경/reset 전체 무효화(단일 DB 트랜잭션 원자성), DB 장애 `503 + no-store` 및 복구 시나리오, 그리고 기존 auth 참조 테스트 이관 후 전체 safe `uv run pytest`가 0 fail로 통과한다. → TC-BFFSID-002 ([시나리오](../../qa/QA-BE-AUTH-005.md#ac-04))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test uv run alembic check && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-AUTH-005.md` (TC-BFFSID-001, TC-BFFSID-002)
- Prove 기대: 실제 PostgreSQL 17(`mywebtemplate_test`) 단일 스토어에서 4102 Hop Signature v1·`429`·2-worker 회전·재사용 family 폐기·전체 무효화·공개 raw 쿠키 `410`·DB `503` 장애/복구 PASS.

## 14. 리뷰 중점

- `backend/internal/session_router.py`가 공개 `server.py` 자동 등록 루프에 절대 포함되지 않는지
- 4102 `/internal/bff-session/login`의 `aud='bff-session'` Hop Signature v1 및 PostgreSQL `T_RATE_LIMIT` IP+계정 `429` rate-limit 적용 여부
- AEAD 키 분리, generation CAS, 공개 `/api/v1/auth/{login,refresh,logout}` `410 Gone` 확인

## 15. 예외 / 에러 / 엣지 케이스

- 동시 refresh 요청 경쟁 시 `SELECT ... FOR UPDATE` + generation CAS가 stale 쓰기를 거절
- logout/비밀번호 변경 시 단일 DB 트랜잭션에서 revocation 기록과 `T_BFF_SESSION` 삭제가 원자적으로 확정

## 16. 실행 계약

- 단계: Stage 2 (`V2-008`, queue order `8`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-auth-005/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: 4102 login Hop Signature v1 + `429` rate-limit 및 공개 Web 쿠키 `410 Gone` 확정.
- 2026-12-08: `BE-PLATFORM-002` Check R2 인계로 내부 리스너에서 refresh/revoke 호출 시 grace store 명시 주입 계약(R2 P2-2)과 single-flight AC의 App JSON `/api/v1/auth/app/refresh` 포함 여부를 명시.
- 2026-12-08: `BE-PLATFORM-003` Check R2/R3 인계 및 PG 17 단일 스토어 Re-Set — Redis/Valkey 제거에 따라 `0003_bff_session_store` (`down_revision = "0002_runtime_state_store"`)에 `T_BFF_SESSION`과 `T_BFF_SESSION_REVOCATION`을 함께 생성하고 `backend/db/metadata.py` 반영 및 `alembic check` drift 0 확인. `alembic/env.py` `on_version_apply` hook이 `alembic_version` REVOKE를 자동 재적용하며, 새 테이블은 default ACL로 `myweb_app` DML 권한을 부여받으므로 `test_database_migrator_role.py`의 앱 테이블 수(14→16) 단언을 갱신한다.
- 2026-12-08: `BE-AUTH-004` (`V2-006`) Check R2 사용자 결정 인계 — `0003_bff_session_store`의 `T_BFF_SESSION` 및 `T_BFF_SESSION_REVOCATION` 컬럼·인덱스·SQL 함수·bind/alias도 `0002`와 동일하게 `DB-NAME-001`~`010` 순정 어휘(프로필 예외 0건: `*_ID`, `*_CNT`, `*_TXT`, `*_DT`, `INSERT_DT`, `UPDATE_DT`, `EXPIRE_DT`, SQL 함수 대문자)로 정합화해 구현한다(현 §5 65행의 임시 초안 이름 `SID_HASH`/`GENERATION`/`CIPHERTEXT`/`*_AT_MS`/`REG_DT`/`UPD_DT`는 `V2-008` 착수 전 순정 컬럼명으로 확정).
- 2026-12-08: `BE-PLATFORM-004` (`V2-007`) Check R2 인계 — ① **R2 `P2-A`:** `backend/lib/JsonPayloadRoute.py:25`의 JSON 디코딩 예외 튜플을 `(ValueError, RecursionError)`로 통합해 4300자리 초과 정수 리터럴도 미인증 401 우선·인증 후 도메인 422로 일관 처리하고 회귀 테스트 추가. ② **R2 `P2-B`:** `backend/tests/test_openapi_contract.py:189` 중첩 JSON 테스트 깊이를 50만+로 올려 `pytest.raises(RecursionError)` 선행 확인으로 `RecursionError` 분기를 실제로 검증.
- 2026-12-08: `BE-AUTH-005` (`V2-008`) Check R1 PASS (`P0 0 / P1 0 / P2 6`) → R2 보강(`P2-1` AEAD 키 교체 시 `authorize` 401 / `logout`·`revoke-all` 204 및 `503` 장애 분리, `P2-2` 4102 기동 전 hop keyring+JWT preflight 및 `/readyz` 503, `P2-3` refresh `notAfterSec=absoluteExpireSec` 상한 및 `LIMIT 32` bounded prune, `P2-4` 잔여 30초 이하 사전 회전, `P2-6` `cryptography>=51.0.1,<52`) → Check R2 PASS (`P0 0 / P1 0 / P2 2`, `output/review/20261208-v2-008-be-auth-005-check-review.md`). R2 `P2-N1`(access Bearer 5분 기본 TTL)은 `FE-WEB-AUTH-004` BFF가 요청당 `4102 /authorize`를 호출하고 요청 간 `expiresIn` 기반 Bearer 캐싱을 금지하는 계약으로 설계 수용, `P2-N2`는 Prove 로그에 전체 승인 env 접두 명시 규칙으로 고정.

- 2026-12-12: private `/internal/bff-session/{login,authorize,logout,revoke-all}`는 POST, health/readiness는 GET으로 유지되며 내부 DELETE는 없다. 공개 BFF는 승인된 `{code,message,requestId}`만 투영하고 사설 진단 원문을 노출하지 않는다(`FE-WEB-START-004` Batch 2).

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-AUTH-005.md`
