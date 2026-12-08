---
id: BE-PLATFORM-001
type: unit
domain: backend
name: API Runtime and Data Safety
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-11
last_verified_at: 2026-07-11
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/lib/**
  - backend/query/**
  - backend/server.py
  - backend/pyproject.toml
  - backend/uv.lock
entrypoints:
  - /healthz
  - /readyz
interfaces:
  - GET /healthz
  - GET /readyz
  - JSON console logs
  - best-effort LOG_DIR file logs
verification:
  - TC-BEPLAT-001~004
links:
  - BE-PLATFORM
  - FRAMEWORK-VERSION-DECISION-20260604
  - QA-WEB-BACKEND-SMOKE
---

# API Runtime and Data Safety

## 1. 목적
FastAPI runtime, SQL loader, transaction, validation, observability, dependency baseline을 안전하게 유지한다.

## 2. 사용자 시나리오 한 줄 요약
모든 Backend API가 표준 응답, 안전한 SQL, requestId, health/readiness 계약을 따른다.

## 3. 현재 상태
Python 3.14.5와 FastAPI 0.136.3 기준으로 Backend dependency-upgrade pass를 수행했다. Pydantic 2.13.4, Uvicorn 0.49.0, SQLAlchemy 2.0.50, pytest 9.0.3 baseline을 채택했다.

## 4. 목표 상태
Python 3.14/FastAPI 0.136/Pydantic 2.13 baseline을 Backend template 기준으로 고정한다. Starlette 1.x는 현 FastAPI dependency contract 밖이므로 0.50.0을 유지한다.

## 5. 포함 범위
health/ready, SQL loader, transaction/idempotency, request validation, logging, dependency decision.

## 6. 제외 범위
Starlette 독립 major jump, 운영 DB 변경, shared rule-gate baseline 대량 정리.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`, `docs/architecture/framework-version-decision.md`.

## 8. 관련 코드 경로
`backend/lib/**`, `backend/query/**`, `backend/server.py`, `backend/pyproject.toml`, `backend/uv.lock` (v1 `backend/requirements.txt`는 `BE-PLATFORM-005`에서 퇴역 삭제).

## 9. 우선 검토할 기존 자산
`docs_old/backend/units/BE-PLATFORM-*.md`, backend tests, requirements.

## 10. 인터페이스
`GET /healthz`, `GET /readyz`, query loader keys, transaction test routes if active.

## 11. 데이터 / 상태 규칙
SQL values use parameter binding, PII is masked, requestId is propagated. Logger initialization must always attach/update one managed JSON console handler, avoid duplicate managed handlers across reloads, and treat file logging as best-effort so an unwritable `LOG_DIR`/`logs` path does not fail imports, pytest collection, or server startup.

## 12. 완료 기준
완료 판정은 `TC-BEPLAT-001~004`, backend pytest, dependency decision doc alignment가 실행 매트릭스와 증거에서 일치할 때만 가능하다.

RS-002의 `Database.py` / `Transaction.py` hardening acceptance scope는 다음 일곱 항목으로 한정한다.

- transaction commit 실패가 호출자에게 그대로 전파되고 성공으로 오인되지 않는다.
- 여러 SQL 파일의 동시 reload에서도 부분 상태나 경쟁 상태 없이 안전한 결과만 노출한다.
- bind parameter와 inline literal을 섞은 SQL은 안전하지 않은 입력으로 거부한다.
- placeholder 판정은 SQL 문자열 literal과 line/block comment 바깥의 실제 placeholder만 계산한다.
- 파일 moved event reload는 이전 경로 제거와 새 경로 반영을 하나의 atomic 상태 전환으로 적용한다.
- 실패한 SQL과 child task에서 실행된 SQL도 누락이나 중복 없이 transaction query count에 포함한다.
- static SQL literal은 로그에 원문 값이 노출되지 않도록 masking한다.

완료된 Database/Transaction 증거는 역사적 PASS로 보존한다. 2026-07-11 후속 Middleware hardening은 동일 BE-PLATFORM-001의 새 RS-002 Go-Check 슬라이스이며 다음 다섯 항목을 별도로 닫아야 한다.

- 예상하지 못한 500 응답도 검증된 requestId를 응답 헤더·본문·예외 로그·access 로그에 동일하게 남긴다.
- 인증 사용자 접근 로그 태스크를 강한 참조로 제한·추적하고 shutdown 전에 drain하며, 실패와 timeout을 구조 로그로 남긴다.
- forwarded IP/proto는 기능 플래그뿐 아니라 신뢰 프록시 peer/CIDR와 유효 IP 판정을 통과할 때만 사용한다.
- 외부 X-Request-Id는 제한된 문자와 최대 길이를 통과할 때만 전파하고 나머지는 서버 UUID로 대체한다.
- streaming/background 응답의 access telemetry는 응답 시작이 아니라 실제 앱/본문 처리 완료 이후의 latency와 SQL count를 반영한다.

완료된 Database/Transaction 및 Middleware 증거는 역사적 PASS로 보존한다. 2026-07-11 후속 UserAccessLog hardening은 동일 BE-PLATFORM-001의 현재 RS-002 Go-Check 슬라이스이며 다음 다섯 항목은 새 증거로 별도 닫아야 한다.

- 실패한 외부 IP 위치 조회 로그의 URL·구조 필드·예외 문맥에 raw client IP를 남기지 않고 기존 PII masking 계약을 따른다.
- 선택적 외부 IP 위치 조회보다 기본 인증 사용자 audit row 저장을 먼저 시도해 공급자 지연·실패가 기본 감사 기록을 막지 않는다.
- 동일한 정규화 public IP의 동시 cache miss는 하나의 in-flight 조회로 합치고 실패한 in-flight 상태를 남기지 않는다.
- IP 위치 cache는 크기가 제한되고, 동일 IP 재조회 여부와 무관하게 만료 항목이 정리된다.
- timeout은 환경변수, `OBSERVABILITY.ip_geo_timeout_ms`, legacy API-policy seconds fallback 순으로 해석하며 누락·오류 값에는 안전한 제한 기본값을 사용한다.

완료된 Database/Transaction, Middleware, UserAccessLog 증거와 Auth/CI 증거는 역사적 또는 별도 증거로 보존한다. 2026-07-11 후속 Error Response/I18n hardening은 동일 BE-PLATFORM-001의 새 RS-002 Go-Check 슬라이스이며 다음 다섯 항목을 새 증거로 별도 닫아야 한다.

- `HTTPException.detail`의 message/code를 안전한 문자열로 정규화하고 임의 raw detail 노출이나 정상 4xx의 직렬화 500 전환을 방지한다.
- 모든 표준 `HTTPException` 오류에 `Cache-Control: no-store`를 적용하면서 호출자가 전달한 헤더와 `WWW-Authenticate`를 보존한다.
- 지원 언어와 q-value를 함께 해석하는 `Accept-Language` 파싱으로 `en`/`ko`를 선택하고 지원 가능한 양수 품질 언어가 없으면 안전한 기본값을 사용한다.
- `AuthRouter`가 실제 사용하는 번역 키를 `en`/`ko` 카탈로그에 모두 제공하고 fallback을 결정적으로 유지한다.
- validation, `HTTPException`, mapped `ServiceError` 응답에서 requestId 헤더와 본문이 항상 같은지 테스트로 고정한다.

완료된 Error Response/I18n 및 이전 platform 증거는 역사적 PASS로 보존한다. 2026-07-11 후속 Common Utils hardening은 동일 BE-PLATFORM-001의 현재 RS-002 Go-Check 슬라이스이며 다음 세 P2를 새 증거로 별도 닫아야 한다.

- `successResponse`는 값이 없어도 `result: null`을 항상 직렬화하고, `errorResponse`는 helper 경계에서 비어 있지 않은 문자열 `code`를 필수로 받는다. HTTP 응답의 `requestId`는 middleware와 OpenAPI 경계에서 계속 필수다.
- `convertKeysToCamelCase`는 서로 다른 원본 키가 동일 camelCase 키로 정규화될 때 데이터를 덮어쓰지 않고 충돌을 결정적으로 거부한다.
- `resetRequestId`는 ContextVar token reset의 예상 실패만 좁게 처리하고, 실패 시 현재 requestId를 비워 stale 요청 문맥이 남지 않게 한다. 예상 밖 실패는 삼키지 않는다.

다중 `@` 식별자의 마스킹 결과는 로그 진단 편의를 위한 명시적 유지 정책이다. `Masking.py`와 해당 동작은 이 슬라이스의 finding 및 구현 범위에서 제외한다.

Common Utils hardening은 `backend/lib/Response.py`, `backend/lib/Casing.py`, `backend/lib/RequestContext.py`와 `backend/tests/test_response.py`, `backend/tests/test_request_context.py`, `backend/tests/test_casing.py`, `backend/tests/test_openapi_contract.py`에서 완료됐다. `backend/lib/OpenAPI.py`와 `backend/lib/Masking.py`는 변경하지 않았다. focused 29건, safe backend 256건/102 skip, platform slice 81건/22 skip, changed 8 files/all 264 files rule-gate findings 0/0/0, git diff check, final GPT R2 Check findings none을 통과했고 `TC-BEPLAT-001~004`는 모두 PASS다. 현재 증거는 `output/go-check/20260711-common-utils-hardening.md`다.

## 13. 검증
Backend pytest, health/readiness smoke, SQL/rule-gate review, Go smoke 실행 매트릭스.

아래 focused verification은 Go-Check에서 새로 실행하고 증거를 남겨야 하며, Ready-Set rebaseline 자체는 실행 통과를 주장하지 않는다.

- commit 예외를 유도해 rollback 후 예외 전파와 false-success 부재를 검증한다.
- multi-file 및 concurrent reload를 반복해 완전한 snapshot만 관찰되는지 검증한다.
- bind와 inline literal이 혼합된 query가 거부되는지 검증한다.
- quoted literal, line comment, block comment 내부의 placeholder 유사 문자열이 parameter count에서 제외되는지 검증한다.
- moved event 처리 중 old/new query key가 atomic하게 교체되는지 검증한다.
- failed SQL 및 child-task SQL이 transaction count에 정확히 반영되는지 검증한다.
- static SQL literal을 포함한 실패 로그에서도 literal 값이 masking되는지 검증한다.
- unhandled 500에서 requestId 헤더·본문·예외/access 로그가 동일한지 검증한다.
- 접근 로그 pending 상한, failure log, shutdown drain/timeout/cancel 경로를 검증한다.
- 신뢰하지 않은 peer와 malformed forwarded IP가 무시되고 허용 CIDR의 유효 IP만 채택되는지 검증한다.
- 공백·과대·비표준 requestId가 UUID로 대체되고 정상 ID는 기존 계약대로 전파되는지 검증한다.
- streaming/background 처리 후의 latency·SQL count 및 late failure access telemetry를 검증한다.
- 외부 IP 위치 조회 실패 로그의 모든 구조 필드와 예외 문맥에서 raw client IP가 노출되지 않는지 검증한다.
- 외부 geo future를 지연시켜도 기본 access-log DB 저장이 먼저 시도되고, geo 실패가 기본 저장 결과를 뒤집지 않는지 검증한다.
- 동일 IP 동시 cache miss가 원격 호출 하나로 합쳐지고 성공·실패·취소 뒤 in-flight 상태가 정리되는지 검증한다.
- unique IP 입력과 TTL 만료를 반복해 cache 상한 및 만료 항목 정리가 보장되는지 검증한다.
- 환경변수와 `OBSERVABILITY.ip_geo_timeout_ms` 우선순위, legacy seconds fallback, invalid-value 기본값을 검증한다.
- 비문자열·중첩·임의 `HTTPException.detail`이 raw payload를 노출하거나 4xx를 500으로 바꾸지 않고 표준 message/code로 정규화되는지 검증한다.
- 401을 포함한 표준 `HTTPException` 오류 전체에서 no-store와 호출자 헤더 및 `WWW-Authenticate`가 함께 보존되는지 검증한다.
- q-value 0, 우선순위, wildcard, 비지원 언어가 섞인 `Accept-Language`에서 지원 언어 선택과 안전한 fallback을 검증한다.
- `AuthRouter` 사용 번역 키가 `en`/`ko` 양쪽에 완비되고 locale별 메시지 및 fallback이 결정적인지 검증한다.
- validation, `HTTPException`, mapped `ServiceError` 각각에서 response `X-Request-Id`와 body `requestId`가 일치하는지 검증한다.
- 값이 없는 성공 응답도 `result: null`을 포함하고, 에러 helper가 누락·공백 code를 거부하며, OpenAPI의 HTTP `requestId` 필수 계약과 일치하는지 검증한다.
- 최상위와 중첩 dict에서 서로 다른 원본 키가 같은 camelCase 키가 될 때 조용한 overwrite 없이 충돌 오류가 발생하고 일반 변환은 유지되는지 검증한다.
- 정상 token reset과 invalid/reused/wrong-context token reset을 각각 검증하고, 예상 reset 실패 뒤 requestId가 `None`으로 수렴하며 예상 밖 오류는 전파되는지 검증한다.

## 14. 리뷰 중점
SQL injection safety, transaction rollback, idempotency, logging, dependency drift.

## 15. 예외 / 에러 / 엣지 케이스
DB down, commit failure, multi-file/concurrent query reload, atomic rename, query reload failure, unique violation, invalid payload, failed SQL count, child-task SQL count, static literal log masking.

## 16. 실행 계약
Dependency upgrades must stay separate from feature Go-Check. This Python/FastAPI upgrade was handled as a dedicated dependency pass; future major upgrades need explicit approval.

## 17. 결정 로그
2026-06-04: Python 3.14.5, FastAPI 0.136.3, Pydantic 2.13.4를 Backend baseline으로 채택했다. Backend pytest와 latest shared `hwi-rule-gate` changed scan은 통과했다. Starlette 1.x는 현 FastAPI dependency contract 밖이므로 0.50.0을 유지한다.
2026-06-22: Logger file handler is best-effort and managed handler setup is idempotent; console JSON logging remains the required baseline.
2026-07-11: accepted Database/Transaction findings P1 3건과 P2 4건을 bounded RS-002 Go-Check로 묶었다. 외부 공유는 승인되지 않아 사용하지 않으며, 구현 후 새 Codex GPT Check review와 TC-BEPLAT 실행 매트릭스가 필요하다.
2026-07-11: 사용자 `수정 ㄱㄱㄱ` 승인으로 Middleware findings P1 3건과 P2 2건을 후속 RS-002 Go-Check로 열었다. 기존 Database/Transaction proof는 역사적 PASS이며 새 middleware 구현·검증·Check는 아직 NOT_RUN이다.
2026-07-11: Middleware 후속 구현은 DB 승인 backend 246건, focused platform 4건, request-trust 14건, changed/all rule-gate findings 0, doc/QA sync 0/0, fresh GPT Check findings 0으로 통과했다. append-style XFF chain P1도 오른쪽 trusted-hop 제거 방식으로 닫았다.
2026-07-11: 사용자 `ㄱㄱㄱㄱ` 승인으로 UserAccessLog findings P1 2건과 P2 3건을 후속 RS-002 Go-Check로 열었다. raw-IP masking, base audit 선저장, same-IP single-flight, bounded cache/expiry cleanup, `OBSERVABILITY.ip_geo_timeout_ms` 우선순위의 새 구현·검증·Check는 NOT_RUN이며, 기존 Database/Transaction 및 Middleware proof는 역사적 PASS다.
2026-07-11: UserAccessLog 후속 구현은 focused UserAccessLog/Middleware 16건, safe backend 153건/102 skip, isolated DB-approved backend 255건, focused TC-BEPLAT 4건/17 deselected, changed 3 files 및 all 264 files rule-gate findings 0/0/0으로 통과했다. 최초 fresh Check의 P2 cleanup-before-cache race를 수정했고 최종 Check findings는 없다. `TC-BEPLAT-001~004`는 모두 PASS지만 doc sync와 QA sync가 NOT_RUN이므로 최종 closure는 pending이다. 증거는 `output/go-check/20260711-user-access-log-hardening.md`다.
2026-07-11: Adapter validator, PST document sync, QA case sync가 각각 error 0 / warning 0으로 통과했다. UserAccessLog 후속 RS-002는 모든 구현·회귀·rule-gate·Check·TC-BEPLAT·sync 증거를 갖춰 `prove_pass`로 닫았다. 기존 Database/Transaction 및 Middleware proof와 RS-004 proof는 역사적 PASS로 보존한다.
2026-07-11: 사용자 현재 `ㄱㄱㄱ` 승인으로 Error Response/I18n 후속 RS-002 Go-Check를 열었다. 안전한 HTTPException detail 정규화, 모든 표준 HTTPException no-store 및 헤더 보존, q-aware 지원 locale 선택, 실제 AuthRouter 번역 키의 en/ko 카탈로그 완비, validation/HTTPException/mapped ServiceError requestId 일치 검증의 구현·focused test·safe backend regression·changed/all rule-gate·fresh GPT Check·TC-BEPLAT-001~004는 모두 NOT_RUN이다. 기존 Database/Transaction, Middleware, UserAccessLog, Auth, CI proof는 역사적 또는 별도 증거로 보존한다.
2026-07-11: Error Response/I18n 후속은 focused 24/3 skip, safe backend 236/102 skip, changed/all rule-gate 0/0/0, final GPT Check findings none, `TC-BEPLAT-001~004` PASS로 닫았다. DB mutation은 수행하지 않았고 증거는 `output/go-check/20260711-error-response-i18n-hardening.md`다.
2026-07-11: 사용자 fix 승인으로 Common Utils 후속 RS-002 Go-Check를 열었다. Response/OpenAPI parity, Casing collision rejection, RequestContext fail-closed reset의 구현·focused test·safe backend regression·changed/all rule-gate·fresh GPT Check·TC-BEPLAT-001~004는 모두 NOT_RUN이다. 다중 `@` 마스킹은 로그 진단 편의를 위해 의도적으로 유지하며 이 슬라이스에서 제외한다.
2026-07-11: Common Utils 후속은 focused 29, safe backend 256/102 skip, platform `TC-BEPLAT` slice 81/22 skip, changed 8/all 264 files rule-gate findings 0/0/0, git diff check PASS로 검증했다. 최초 Check의 P2 BaseModel serialized-result overwrite는 `setdefault`와 회귀 테스트로 닫았고 final GPT R2 Check findings는 없다. `TC-BEPLAT-001~004`가 모두 PASS하여 `prove_pass`로 닫았다. 최종 revision은 `34ca71bbc9e404359f1d34172f5ace352e2ed1a9`, post-Go fingerprint는 `3a7adf043bd52da345fe31c48b71a1c6e1ba3cc815bdacb64459b9e2cac333d5`, snapshot은 `2026-07-11T20:47:23+09:00`이며 worktree는 dirty로 보존됐다. DB mutation, deploy/server/browser/VCS 작업, 외부 공유는 승인되지 않아 수행하지 않았다.

## 18. 관련 문서
`BE-PLATFORM`, `FRAMEWORK-VERSION-DECISION-20260604`, `QA-WEB-BACKEND-SMOKE`, `output/go-check/20260711-common-utils-hardening.md`.
