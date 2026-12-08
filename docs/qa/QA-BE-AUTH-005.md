---
schema_version: hwi.qa-scenario/v0
id: QA-BE-AUTH-005
unit_id: BE-AUTH-005
type: qa_scenario
domain: backend
name: QA Scenario for BE-AUTH-005
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-AUTH-005
  - BE-AUTH
  - COMMON-INDEX
---

# QA Scenario: BE-AUTH-005

- Unit: `docs/backend/units/BE-AUTH-005_internal-bff-session-store-port.md` · Stage 2 / `V2-008`
- [QA master](../ops/qa-master-test-cases.md) · TC-BFFSID-001, TC-BFFSID-002
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-008-AC-01-go-smoke-api | AC-01 | TC-BFFSID-001 | go-smoke | api | AC-01: 공개 API 포트(4101) 및 OpenAPI 스키마에서 `/internal/bff-session/*`가 404/미노출이고, 공개 `/api/v1/auth/{login,refresh,logout}`가 `410 Gone` (`AUTH_410_WEB_COOKIE_RETIRED`)을 반환하며 App JSON `/api/v1/auth/app/*`는 정상 유지된다. | PASS |
| <a id="ac-02"></a>V2-008-AC-02-go-smoke-api | AC-02 | TC-BFFSID-001 | go-smoke | api | AC-02: 내부 리스너(4102)가 `aud='bff-session'` Hop Signature v1을 검증(위조/누락 403)하고 `/internal/bff-session/login`에서 서명 IP + 계정 기준 PostgreSQL `T_RATE_LIMIT` rate-limit(`429 + Retry-After`)을 강제한다. | PASS |
| <a id="ac-03"></a>V2-008-AC-03-go-smoke-mixed | AC-03 | TC-BFFSID-001, TC-BFFSID-002 | go-smoke | mixed | AC-03: PostgreSQL `T_BFF_SESSION` 저장값이 `MYWEB_SESSION_AEAD_KEY` AEAD 암호문이며 평문 JWT가 포함되지 않고, 2-worker 동시 만료 요청에서 single-flight 회전 1회 및 폐기 refresh 재사용 시 family 무효화가 통과한다. | PASS |
| <a id="ac-04"></a>V2-008-AC-04-go-smoke-mixed | AC-04 | TC-BFFSID-002 | go-smoke | mixed | AC-04: `0003_bff_session_store` `alembic check` 0 drift, 단일 logout, 비밀번호 변경/reset 전체 무효화, DB 장애 `503 + no-store` 및 복구 시나리오, 그리고 기존 auth 참조 테스트 이관 후 전체 safe `uv run pytest`가 0 fail로 통과한다. | PASS |
| BE-AUTH-005-PROVE-1 | 위 AC 전체 | TC-BFFSID-001, TC-BFFSID-002 | full-run | api | 실제 PostgreSQL 17(`mywebtemplate_test`) 단일 스토어에서 4102 Hop Signature v1·`429`·2-worker 회전·재사용 family 폐기·전체 무효화·공개 raw 쿠키 `410`·DB `503` 장애/복구 PASS. | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BFFSID-001 | P0 | PY | api | 테스트 공개 4101·내부 4102, PostgreSQL 17 `0003_bff_session_store` | 공개 ASGI/OpenAPI의 private 경로 비노출, 폐쇄 Web login/refresh/logout와 정상 App JSON 로그인→갱신→로그아웃, 내부 서명·IP+계정 rate-limit과 `T_BFF_SESSION` AEAD 저장 형태를 확인한다. | 공개 internal 404·스키마 제외, Web 410/AUTH_410_WEB_COOKIE_RETIRED, App 인증·폐기 정상, 내부 권한 검증·429 + Retry-After, AEAD 평문 0. | 포트·경로별 상태·헤더 속성·저장 형태 |
| TC-BFFSID-002 | P0 | PY | mixed | 승인된 PostgreSQL 17 `mywebtemplate_test`, 두 워커 | 원인별 새 활성 세션 A와 대조 계정 B로 single-flight/refresh 재사용·family 폐기, logout·실제 비밀번호 변경·reset을 각각 실행한다. DB 장애/복구 뒤 폐기·대조 세션, `0003_bff_session_store` alembic check와 기존 auth 이관 후 safe pytest를 확인한다. | 회전 1회, 폐기 대상만 복원 불가·B 유효, 503 + no-store, drift 0·테스트 실패 0. | API·폐기 전후·migration/pytest |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test uv run alembic check && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest
```

- Go 증거: `output/go-check/be-auth-005/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
