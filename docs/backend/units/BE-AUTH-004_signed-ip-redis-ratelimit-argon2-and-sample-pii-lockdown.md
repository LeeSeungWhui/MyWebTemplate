---
id: BE-AUTH-004
type: unit
domain: backend
name: Hop Signature v1, PostgreSQL 17 Atomic Rate-Limit/Nonce/Idempotency, /readyz, Argon2id/PyJWT & Sample PII Lockdown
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
  - backend/config.example.ini
  - backend/db/metadata.py
  - backend/alembic/versions/0002_runtime_state_store.py
  - backend/query/runtimeState.sql
  - backend/query/auth.sql
  - backend/query/idempotency.sql
  - backend/query/sample.sql
  - backend/lib/Config.py
  - backend/lib/Database.py
  - backend/lib/ServiceError.py
  - backend/lib/RuntimeState.py
  - backend/lib/Middleware.py
  - backend/lib/RequestTrust.py
  - backend/lib/RateLimit.py
  - backend/lib/Idempotency.py
  - backend/lib/RefreshGraceCache.py
  - backend/lib/Auth.py
  - backend/service/AuthService.py
  - backend/router/AuthRouter.py
  - backend/router/CommonRouter.py
  - backend/service/CommonService.py
  - backend/router/SampleReadOnlyRouter.py
  - backend/service/SampleService.py
  - backend/server.py
  - backend/run.py
  - backend/run.sh
  - scripts/cli/seed_demo_user.py
  - docs/contracts/hop-signature-v1-vectors.json
entrypoints:
  - /api/v1/auth/login
  - /api/v1/auth/signup
  - /api/v1/auth/password-change
  - /api/v1/sample/overview
  - /readyz
interfaces:
  - POST /api/v1/auth/login
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/password-change
  - GET /api/v1/sample/overview
  - GET /readyz
verification:
  - docs/qa/QA-BE-AUTH-004.md
  - TC-BEASYNC-005, TC-BEASYNC-006, TC-BEASYNC-007
links:
  - BE-AUTH
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-AUTH-004: Hop Signature v1, PostgreSQL 17 Atomic Rate-Limit/Nonce/Idempotency, /readyz, Argon2id/PyJWT & Sample PII Lockdown

## 1. 목적

외부 데몬을 PostgreSQL 17 단일 스토어로 유지하면서(2026-12-08 사용자 결정으로 Redis/Valkey 제거), Alembic `0002_runtime_state_store`(`T_HOP_NONCE`, `T_RATE_LIMIT`, `T_REFRESH_GRACE`)를 도입해 Hop Signature v1 공유 벡터 검증·신뢰 프록시 규칙·PostgreSQL 원자적 다중 워커 rate-limit/멱등성/`RefreshGraceCache`·`CommonRouter.py`/`CommonService.py` `/readyz` DB 헬스·`pwdlib` Argon2id·PyJWT·Sample PII/PROD 차단을 구현하고 `AuthRouter.py:117` 위반과 `P2-C`(`upsertTokenStateEntry` PG `25P02`)를 해소한다.

## 2. 사용자 시나리오 한 줄 요약

다중 워커 환경에서 Hop Signature v1(`X-MyWeb-Hop-*`)과 신뢰 프록시 규칙으로 서로 다른 IP가 독립 처리되고 동일 IP는 PostgreSQL 17 테이블을 통해 워커 간 공유 `429 + Retry-After`로 차단되며, DB 장애 시 `/readyz`와 rate-limit 모두 메모리 우회 없이 `503` fail-closed로 응답하고, 비밀번호는 Argon2id로 저장되며, PROD에서 sample API는 실데이터 조회·쓰기를 허용하지 않는다.

## 3. 현재 상태

인메모리 dict rate-limit, 비서명 forwarding 헤더, 단일 프로세스 메모리 `RefreshGraceCache`, PBKDF2-only 해시, `AuthService.upsertTokenStateEntry` PG `25P02` 잠복 결함(`P2-C`), 공개 sample GET의 `adminEmail` 노출 위험, `AuthRouter.py:117` 기존 룰게이트 위반이 존재한다.

## 4. 목표 상태

PostgreSQL 17 단일 스토어(`0002_runtime_state_store`, `alembic check` drift 0, Redis/Valkey 의존 0), Hop Signature v1(`hop-signature-v1-vectors.json` 일치) + 신뢰 프록시 규칙 + `T_HOP_NONCE` 원자적 1회 소비, `T_RATE_LIMIT` 원자적 다중 워커 rate-limit + `T_REQUEST_IDEMPOTENCY` PG 단일 멱등성 + `T_REFRESH_GRACE` 공유 grace 캐시 + `CommonRouter.py` `/readyz` DB fail-closed `503`, `pwdlib` Argon2id + PyJWT, PROD sample 차단 및 GET `ensureBootstrap()`/`adminEmail` readback 제거.

## 5. 포함 범위

- `backend/db/metadata.py` 및 `backend/alembic/versions/0002_runtime_state_store.py` (`down_revision = "0001_v2_initial"`): `DB-NAME-001`~`010` 순정 어휘(프로필 예외 0건)로 `T_HOP_NONCE` (`KEY_ID`, `NONCE_ID` PK, `EXPIRE_DT` `TIMESTAMPTZ`), `T_RATE_LIMIT` (`BUCKET_ID` PK, `WINDOW_START_DT`, `HIT_CNT`, `BLOCK_EXPIRE_DT` NULLABLE, `EXPIRE_DT`), `T_REFRESH_GRACE` (`TOKEN_JTI_ID` PK, `ACCESS_JTI_ID`, `REFRESH_JTI_ID`, `ISSUE_DT`, `ACCESS_MIN_CNT`, `REFRESH_MIN_CNT`, `EXPIRE_DT`) 및 3개 만료 인덱스(`ix_*_expire_dt`) 추가, `alembic check` drift 0, `test_database_migrator_role.py` 앱 테이블 수(11→14) 갱신. Redis/Valkey 패키지·설정·데몬 의존 0건.
- `backend/lib/RuntimeState.py`: primary DB `postgresql` 및 `MYWEB_STATE_TAG_SECRET`(UTF-8 ≥32B) 중앙 검증. `APP_ENV=prod`에서는 `server.py` 기동 시 DB 연결 전 fail-fast 거부; 설정 오류와 DB 장애를 구분해 `AUTH_503_RUNTIME_CONFIG` / `IDEMPOTENCY_503_RUNTIME_CONFIG`와 `/readyz` `503`을 반환(시크릿 값 비노출).
- `backend/lib/RequestTrust.py`: Hop Signature v1 (`aud='public-api'`, `X-MyWeb-Client-Ip`/`X-MyWeb-Hop-{Kid,Ts,Nonce,Sig}`, `MYWEB_INTERNAL_HOP_KEYS_JSON`, ±30s, PostgreSQL `T_HOP_NONCE` `INSERT ... ON CONFLICT (KEY_ID, NONCE_ID) DO NOTHING` TTL 90s 일회성 소비, `docs/contracts/hop-signature-v1-vectors.json` 통과) + 신뢰 프록시 규칙(서명 헤더 있으면 무조건 검증/거부 403; 없으면 loopback nginx peer에서만 `X-Real-IP`/XFF 허용)
- `backend/lib/RateLimit.py`: PostgreSQL 17 원자적 예약·해제(`T_RATE_LIMIT`, `INSERT ... ON CONFLICT (BUCKET_ID) DO UPDATE`, `MYWEB_STATE_TAG_SECRET` 기반 HMAC 태그로 원시 IP/계정 비저장), DB 장애 및 설정 오류 시 인메모리 우회 없이 `503` fail-closed
- `backend/router/CommonRouter.py` & `backend/service/CommonService.py` `/readyz`: PostgreSQL 17 연결·풀 고갈 헬스 검사(비정상이면 `503` fail-closed)
- `backend/lib/Idempotency.py`: PostgreSQL `T_REQUEST_IDEMPOTENCY` unique PK + 동일 트랜잭션 journal 확정 및 완료 응답 단일 정본 replay
- `backend/lib/Auth.py`, `backend/service/AuthService.py`, `backend/lib/RefreshGraceCache.py`, `backend/router/AuthRouter.py`, `backend/server.py`, `scripts/cli/seed_demo_user.py`: `pwdlib` Argon2id(thread pool, dummy verify, UTF-8 bytes 안전 처리) + PyJWT 선행 완료 상태 유지(`python-jose`/`ecdsa`/`rsa`/`pyasn1`/`redis` 0건 및 Python 3.14/3.15 `pip-audit --strict` exit 0 유지) + `RefreshGraceCache` PostgreSQL `T_REFRESH_GRACE` 이관(TTL·상한·`T_TOKEN.TOKEN_PAYLOAD_JSON` NULL 유지) 및 refresh 원자적 claim(동시 2요청 → 회전 1회) + R3 `P2-C` 해소(`AuthService.upsertTokenStateEntry` PG `25P02` 분리: refresh REVOKED 충돌 vs logout `ON CONFLICT`/savepoint 멱등) + 실행 모드 판정 일원화(`isApiDocsEnabled` ↔ `server.py` auth runtime) + v2 Argon2id/async 데모 계정 시드 갱신(DML-only·기존 `configuredDatabaseUrl` 가드 유지) + `AuthRouter.py:117` `FASTAPI-BE-033` 1건 해소 (`Auth.py`/`AuthService.py` 6건 위반은 `BE-PLATFORM-002`에서 선행 해소 완료)
- `backend/router/SampleReadOnlyRouter.py`(신규 PROD 정적 읽기 전용 라우터) & `backend/router/SampleRouter.py`(PROD 비등록 유지) & `backend/service/SampleService.py` & `backend/server.py`: `APP_ENV=prod` 기본 sample router 비등록, 명시 ON이어도 실데이터 미조회·쓰기 미등록, GET `ensureBootstrap()` 및 `adminEmail` 공개 차단

## 6. 제외 범위

- v1 PBKDF2 롤백 호환 선배포 (클린 템플릿 교체로 제외)
- `BffSessionStore` 내부 포트 (`BE-AUTH-005` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `backend/config.example.ini`
- `backend/db/metadata.py`
- `backend/alembic/versions/0002_runtime_state_store.py`
- `backend/query/runtimeState.sql`, `backend/query/auth.sql`, `backend/query/idempotency.sql`, `backend/query/sample.sql`
- `backend/lib/Config.py`, `backend/lib/Database.py`, `backend/lib/ServiceError.py`, `backend/lib/RuntimeState.py`, `backend/lib/Middleware.py`
- `backend/lib/RequestTrust.py`
- `backend/lib/RateLimit.py`
- `backend/lib/Idempotency.py`
- `backend/lib/RefreshGraceCache.py`
- `backend/lib/Auth.py`
- `backend/service/AuthService.py`
- `backend/router/AuthRouter.py`
- `backend/router/CommonRouter.py`
- `backend/service/CommonService.py`
- `backend/router/SampleReadOnlyRouter.py`
- `backend/service/SampleService.py`
- `backend/server.py`, `backend/run.py`, `backend/run.sh`
- `scripts/cli/seed_demo_user.py`
- `docs/contracts/hop-signature-v1-vectors.json`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-AUTH-004.md`

## 10. 인터페이스

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/password-change`
- `GET /api/v1/sample/overview`
- `GET /readyz`

## 11. 데이터 / 상태 규칙

- DB(PostgreSQL 17) 장애 시 rate-limit, hop nonce 검증, `/readyz`는 인메모리 우회 없이 `503` fail-closed로 응답한다.
- `T_RATE_LIMIT.BUCKET_ID`는 `MYWEB_STATE_TAG_SECRET` HMAC 태그로 저장하며 비밀번호·토큰·쿠키·원시 IP는 DB/로그에 절대 기록하지 않는다.
- Redis/Valkey 패키지·데몬을 도입하지 않는다.

## 12. 완료 기준

- AC-01: `0002_runtime_state_store` `alembic check` drift 0 및 `docs/contracts/hop-signature-v1-vectors.json` 공유 벡터가 BE에서 100% 통과하며, 2-worker 통합 테스트에서 PostgreSQL 17 단일 스토어(`T_RATE_LIMIT`)를 통해 서로 다른 IP 독립, 동일 IP 워커 간 한도 공유, 동일 계정 IP 무관 한도 유지, 초과 시 `429 + Retry-After`가 검증된다. → TC-BEASYNC-005 ([시나리오](../../qa/QA-BE-AUTH-004.md#ac-01))
- AC-02: 위조/재사용된 `X-MyWeb-Hop-*` 헤더는 `T_HOP_NONCE`로 403 거부, 비신뢰 peer XFF는 무시, DB 장애 시 `CommonRouter.py` `/readyz`와 인증 rate-limit 모두 메모리 우회 없이 `503` fail-closed 동작한다. → TC-BEASYNC-005 ([시나리오](../../qa/QA-BE-AUTH-004.md#ac-02))
- AC-03: 신규 가입/비밀번호 변경/`scripts/cli/seed_demo_user.py` 시드(DML-only, `configuredDatabaseUrl` 가드 유지)가 Argon2id 해시(비ASCII UTF-8 포함)와 선행 완료된 PyJWT 토큰으로 발급·검증되며(`python-jose`/`ecdsa`/`rsa`/`pyasn1`/`redis` 0건 및 Python 3.14/3.15 `pip-audit --strict` exit 0 유지), `RefreshGraceCache`의 PostgreSQL `T_REFRESH_GRACE` 이관(TTL·상한·`T_TOKEN.TOKEN_PAYLOAD_JSON` NULL 유지)·refresh 원자적 claim(동시 2요청 → 회전 1회)·`P2-C`(`upsertTokenStateEntry` PG `25P02` 해소)·실행 모드 판정 일원화 및 `AuthService.py`/`Auth.py`/`AuthRouter.py` `rule_gate --changed` 0/0/0을 통과한다. → TC-BEASYNC-006 ([시나리오](../../qa/QA-BE-AUTH-004.md#ac-03))
- AC-04: 멱등성 중복 요청·동시 요청이 단일 업무 쓰기만 확정한다. → TC-BEASYNC-006 ([시나리오](../../qa/QA-BE-AUTH-004.md#ac-04))
- AC-05: `APP_ENV=prod`에서 sample router가 비등록되며, sample ON이어도 공개 GET에 실데이터 `adminEmail`과 `ensureBootstrap()`/쓰기가 차단된다. → TC-BEASYNC-007 ([시나리오](../../qa/QA-BE-AUTH-004.md#ac-05))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_request_trust.py tests/test_auth_router_hardening.py tests/test_sample_public_api.py tests/test_idempotency.py
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-AUTH-004.md` (TC-BEASYNC-005, TC-BEASYNC-006, TC-BEASYNC-007)
- Prove 기대: 실제 PostgreSQL 17(`mywebtemplate_test`, `myweb_app` DDL 불가) 단일 스토어 환경에서 `0002_runtime_state_store` drift 0·Hop Signature v1·2-worker rate-limit·`/readyz` DB fail-closed·멱등성·Argon2id·PyJWT·Sample PII 차단 PASS (Redis/Valkey 미사용).

## 14. 리뷰 중점

- Hop Signature v1 공유 벡터 및 신뢰 프록시 우선순위(서명 헤더 우선, 비신뢰 peer XFF 무시) 구현 정확성
- PostgreSQL 17 `INSERT ... ON CONFLICT DO UPDATE`로 user+IP 예약 원자성 및 `CommonRouter.py` `/readyz` DB fail-closed `503`
- timing attack 방지를 위한 dummy Argon2id verify 및 Sample GET 민감 키 차단

## 15. 예외 / 에러 / 엣지 케이스

- 동시 로그인 요청 경쟁 시 예약 슬롯 누수 방지(try/finally 해제)
- 시계차 ±30초 초과 내부 hop 서명 즉시 거절

## 16. 실행 계약

- 단계: Stage 2 (`V2-006`, queue order `6`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-auth-004/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: `/readyz` 실제 경로(`CommonRouter.py`) 정합 확정.
- 2026-12-08: `BE-PLATFORM-002`에서 `PyJWT 2.15.1` 전환 및 `Auth.py`/`AuthService.py` 6건 위반을 선행 완료. 본 Unit은 `jose` 계열 및 `redis` 패키지 0건·양쪽 Python `pip-audit --strict` exit 0 유지, `RefreshGraceCache` PG `T_REFRESH_GRACE` 이관 및 refresh 원자적 claim(R2 P2-1), 실행 모드 판정 일원화(P2-6), `AuthRouter.py:117` 1건 해소를 소유한다.
- 2026-12-08: `BE-PLATFORM-003` Check R2/R3 인계 — `scripts/cli/seed_demo_user.py`는 이미 `configuredDatabaseUrl` 연결 전 DB 가드 및 DML-only로 전환 완료(중복 구현 금지, Argon2id 전환 시 DML-only 유지). `ensureTokenStateStore`/`ensureIdempotencyStore`/`ensureBootstrapStorage` 이름 정리 및 `ensureSeedUser` 예외를 `ServiceError`로 통일 권장. 또한 R3 `P2-C`(기존 HEAD 잠복 결함): `AuthService.upsertTokenStateEntry`(`AuthService.py:140-173`)가 `@transaction("main_db")` 내부 INSERT 실패 후 같은 트랜잭션에서 `auth.updateTokenState`를 재시도해 PG에서 `25P02 InFailedSQLTransactionError`가 발생하므로, refresh의 `REVOKED` 충돌은 재사용 감지/grace로, logout은 `ON CONFLICT` 또는 `savepoint()` 멱등 처리로 분리한다.
- 2026-12-08 (아키텍처 Re-Set — 사용자 확정): 스타터 템플릿의 외부 데몬 최소화를 위해 **Redis/Valkey를 전면 제거하고 PostgreSQL 17 단일 스토어(`0002_runtime_state_store`: `T_HOP_NONCE`, `T_RATE_LIMIT`, `T_REFRESH_GRACE` + 기존 `T_REQUEST_IDEMPOTENCY`)**로 통합 확정. 멀티 워커 원자성 및 DB 장애 시 `503` fail-closed 보안 계약은 100% 동일 유지.
- 2026-12-08 (Check R1 PASS — `output/review/20261208-v2-006-be-auth-004-check-review.md`): 독립 리뷰어 R1(`30f8c167`, Opus 5.5 XHigh) 판정 **PASS (`P0 0 / P1 0 / P2 5`)**, 조건부 `ready_for_prove` 동의. `P2-5` 문서 드리프트는 메인 문서 동기화로 즉시 반영. 잔여 P2 4건(`P2-1` 기동 시 `MYWEB_STATE_TAG_SECRET`/PG dialect 검증 및 설정 오류 코드 분리, `P2-2` 회귀·동시성 테스트 6건 보강, `P2-3` `verifyPassword` `PwdlibError` 처리, `P2-4` `0002_runtime_state_store` 컬럼명 `DB-NAME-003` 예외 등록 vs `HIT_CNT` 개명 결정)은 사용자 보고 및 결정에 따라 처리한다.
- 2026-12-08 (Check R2 PASS — 사용자 확정 "0002 완전 순정 어휘 + R2 보강"): 사용자 지시에 따라 `0002_runtime_state_store` 전 컬럼·인덱스·SQL bind/alias를 `DB-NAME-001`~`010` 순정 어휘(`*_ID`/`*_CNT`/`*_DT`/`EXPIRE_DT`, 프로필 예외 0건)로 전환하고 R1 `P2-1`~`P2-5` 5건을 모두 보강 완료. 새 독립 리뷰어 R2(`81c23116`, Opus 5.5 XHigh) 판정 **PASS (`P0 0 / P1 0 / P2 3`)**, 승인 PG 17.12 pytest **739/739 (skip 0)**, `db-naming --all` 0/0/0(예외 0), BE+DB `--all` 기존 3건만. R2 잔여 소형 P2 3건은 후속 Unit으로 명시 인계: `P2-2`(`runtimeState.sql` DB 함수 2곳 대문자화)와 `P2-3`(`/readyz` 설정 오류 분기 `db: "skipped"`) → `BE-PLATFORM-004` (`V2-007`), `P2-1`(`frontend-web/apps/web/tools/artifact-test.mjs` `MYWEB_STATE_TAG_SECRET` 주입) → `FE-WEB-AUTH-004` (`V2-009`).

- 2026-12-12: 인증 계열 공개 operation은 계속 `GET`(세션·me)과 `POST`(login/signup/reset/password-change)만 쓰며, Hop Signature canonical method도 uppercase `GET`/`POST`로 한정된다. Sample PII 차단·Argon2id/PyJWT 계약은 변경 없다(`FE-WEB-START-004`).

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-AUTH-004.md`
