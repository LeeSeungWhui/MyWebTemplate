---
id: FE-WEB-START-004
type: unit
domain: frontend-web
name: React Common v1.1 & TanStack Start v1.0 Standard Integration (Step 2)
status: set
spec_status: set
build_status: implemented
verification_status: prove_pass
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-13
last_verified_at: 2026-12-13
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
  - docs/architecture/framework-version-decision.md
code_paths:
  - frontend-web/apps/web/src/**
  - frontend-web/apps/showcase/src/**
  - frontend-web/packages/ui/src/**
  - frontend-web/packages/api-codegen/**
  - frontend-web/apps/web/tests/**
  - frontend-web/apps/showcase/tests/**
  - frontend-web/pnpm-lock.yaml
  - frontend-web/apps/*/package.json
  - frontend-web/apps/*/vite.config.ts
  - frontend-web/apps/*/tools/**
  - frontend-web/packages/ui/package.json
  - backend/server.py
  - backend/internal/**
  - backend/lib/Auth.py
  - backend/lib/I18n.py
  - backend/lib/JsonPayloadRoute.py
  - backend/lib/RateLimit.py
  - backend/lib/Response.py
  - backend/lib/ServiceError.py
  - backend/db/target.py
  - backend/service/ProfileService.py
  - backend/router/**
  - backend/dto/**
  - backend/tests/**
  - docs/contracts/api-v1.openapi.json
  - docs/contracts/hop-signature-v1-vectors.json
  - scripts/cli/check_ui_artifact.py
  - scripts/cli/test_check_ui_artifact.py
  - .github/workflows/frontend-web.yml
  - .gitignore
entrypoints:
  - /
  - /login
  - /signup
  - /forgot-password
  - /reset-password
  - /dashboard
  - /dashboard/tasks
  - /dashboard/settings
  - /api/bff/$
  - http://showcase.localhost:4110/
  - http://showcase.localhost:4110/component
  - http://showcase.localhost:4110/portfolio
  - http://showcase.localhost:4110/sample/**
interfaces:
  - Api.loadData
  - Api.useGet
  - Api.usePost
  - useAppForm / extendForm
  - GET /api/v1/**
  - POST /api/v1/**
  - ALL /api/bff/$
verification:
  - docs/qa/QA-FE-WEB-START-004.md
  - TC-RCTS-001, TC-RCTS-002, TC-RCTS-003, TC-RCTS-004, TC-RCTS-005, TC-RCTS-006, TC-RCTS-007, TC-RCTS-008, TC-RCTS-009
links:
  - FE-WEB-START
  - COMMON-INDEX
  - myweb-hwi-work-profile
  - FE-WEB-START-002
  - FE-WEB-START-003
  - FE-WEB-AUTH-004
  - FE-WEB-DASHBOARD-002
  - FE-WEB-PUBLIC-002
  - FE-WEB-RELEASE-001
---

# FE-WEB-START-004: React Common v1.1 & TanStack Start v1.0 Standard Integration (Step 2)

## 1. 목적

React Common Base v1.1(`RC-00`–`RC-29`)과 TanStack Start Extension v1.0(`TS-01`–`TS-10`)을 결합한 `tanstack-start-rule-preset`을 MyWebTemplate Web + Backend의 활성 정본으로 고정한다. 2026-12-07 v2 계약(Valtio `useEasyObjRef`/`useEasyListRef`, `px` 전용 스타일, 부분 7섹션 마커, 부분 적용 규칙)을 2026-12-12 표준으로 대체하고, 코드·프로필·CI·문서·QA가 같은 계약을 가리키도록 만든다.

## 2. 사용자 시나리오 한 줄 요약

두 앱은 같은 폼 factory와 상태·스타일 규칙을 따른다. 원격 업무 데이터는 Core만 `Api`로 조회·변경한다. Showcase는 로컬 데모만 제공한다. 개발자는 단일 프로필의 gate와 CI로 이 경계를 재현한다.

## 3. 현재 상태

- 2026-12-12 기준 Batch 1–7 구현이 체크아웃에 반영되어 있다: Backend GET/POST 전환, `{code,message}` 정규화와 BFF safe projection, `Api` 3-method facade, 중앙 오류 알람, `@myweb/ui/form` 공유 factory와 Showcase `extendForm`, `useState`/`useImmer`/`Zustand`, `rem` 전환, 7섹션 마커.
- 이전 구현자의 단독 preset 통과 보고는 현행 판정 근거가 아니다. 수정된 소스로 검사와 검토 원장을 새로 작성한다.
- Batch 8에서 미사용 auth 헬퍼 제거, CI `--error-on-warnings`/`--retired valtio`, 공식 프로필 전환, 문서 동기화와 V2-014 큐 등록을 반영했다. 첫 구현 검토에서 한국어 기본 오류, 로그인 통신 실패 안내, 이전 QA 증거 보존, 산출물 테스트의 CI 포함 여부와 그림자 단위 판정이 지적됐다. 수정과 독립 재검증은 기획 승인과 별개다.
- 위험도는 높음이다. 게스트의 인증 실패·재시도, 회원의 대시보드 조회·쓰기와 로그아웃, 별도 호스트의 정적 데모가 공통 레이어를 사용한다. Core와 Showcase의 상태·통신은 공유하지 않는다. [기존 디자인 기준](../page-design-spec.md)의 양 테마, 로딩·빈 목록·실패·재시도·포커스 상태를 유지한다.

## 4. 목표 상태

- `docs/hwi-work-profile.md`가 `tanstack-start-rule-preset` + `fastapi-backend-rule-preset` + `db-naming-rule-preset`과 exact RC/TS grant를 갖고, `React Common Rule Exceptions` 표가 비어 있다(승인 예외 0건).
- 모든 컴포넌트는 7섹션 마커를 유지한다. 공개 업무는 GET/POST만 쓰며 Core의 원격 loader는 `Api.loadData`, 뷰는 `Api.useGet`/`Api.usePost`를 사용한다. Showcase는 외부 업무 API를 호출하지 않는다.
- 문서(AGENTS/README/index/common-rules/framework decision/module/unit/QA master)가 같은 계약과 superseded 이력을 서술한다.
- 3개 preset `--all --fail-on-warn`과 `--changed`, doc/QA sync가 오류 0으로 재현된다.

## 5. 포함 범위

- Batch 0(정책·프로필·문서): `docs/hwi-work-profile.md` frontmatter·본문, `docs/common-rules.md`, `docs/architecture/framework-version-decision.md`, 루트 `AGENTS.md`/`README.md`, `docs/index.md`, 본 Unit과 `docs/qa/QA-FE-WEB-START-004.md`.
- Batch 1(Backend 기반·오류): `backend/lib/{Response,ServiceError}.py`, 중앙 오류 메시지·상태 매핑, 검증 실패 fallback, 요청 ID 정본화.
- Batch 2(HTTP 계약 전환): 공개 7개 operation(PUT 5·DELETE 2) → POST `/{id}/update`·`/{id}/delete`, OpenAPI·생성 SDK·BFF·Core 호출부·테스트 동시 전환, 405 비전달, bodyless delete.
- Batch 3(도구·디자인 기반): Biome width 120/2 spaces/single quotes·warning 승격, ESLint scope, Vite/Compiler collector, `check_ui_artifact.py` rem 판정, CI.
- Batch 4(공유 폼): `packages/ui/src/form` factory·어댑터, `apps/showcase/src/lib/form` `extendForm`, Zod `parse()`, 첫 무효 필드 포커스, IME `229`.
- Batch 5–7(Core·Showcase): `Api` facade, 중앙 오류 알람, SSR 상태 격리, 라우트·컴포넌트 전환, Valtio/Easy 제거와 lock 정리.
- Batch 8(교차 마감): RC 명명·타입·주석·정렬 잔여, workflow, 최종 프로필과 문서·QA 정합.
- Batch 8의 독립 검토 지적은 이 단계 안에서 수정한다. 과거 증거·CI는 AC-01/08, HTTP·오류 언어·로그인·알림·상태는 AC-02~05, 폼·렌더링·그림자 판정은 AC-06~08, 빌드·SBOM은 AC-09로 재검증한다.
- Batch 9(별도 인수): 메인이 Go smoke 9행과 독립 Check 판정을 확인한 후에만 전체 Prove를 수행한다. Batch 8 검증은 전체 Prove를 대체하지 않는다.

## 6. 제외 범위

- `frontend-app/**` 활성화(별도 승인 전 보류).
- Framework major 업그레이드, 새 rule exception, waiver·suppression 도입.
- 운영 컷오버·live DB 변경·VCS 이력 변형. 기존 V2-013의 운영 반영은 당시 계약의 기록이다. V2-014의 변경은 운영에 반영하지 않으며 배포하려면 새 릴리스 행과 별도 승인이 필요하다.
- `docs/set/READY-SET-*.md` 3종의 승인·행 추가(메인 소유). 본 Unit은 인용만 한다.

## 7. 필수 규칙 문서

- `docs/common-rules.md`
- `docs/hwi-work-profile.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/react-common-rule-preset.md` (Base v1.1)
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-rule-preset.md` (Extension v1.0)
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/fastapi-backend-rule-preset.md`, `db-naming-rule-preset.md`

## 8. 관련 코드 경로

- `frontend-web/apps/web/src/lib/api/{index,client,extractApiError,requestTarget}.ts`
- `frontend-web/apps/web/src/lib/ui/notificationStore.ts`, `frontend-web/apps/web/src/lib/ui/NotificationHost.tsx`, `frontend-web/apps/web/src/router.tsx`
- `frontend-web/apps/web/src/server/{originPolicy,bffTransport,sessionAuth,hopSignature}.server.ts`
- `frontend-web/packages/ui/src/{components,form,styles}/**`, `frontend-web/apps/showcase/src/{components,lib/form}/**`
- `frontend-web/apps/web/src/routes/**`, `frontend-web/apps/showcase/src/routes/**`
- `backend/router/*.py`, `backend/lib/{Response,ServiceError,JsonPayloadRoute}.py`, `backend/dto/*.py`
- `scripts/cli/check_ui_artifact.py`, `.github/workflows/frontend-web.yml`

## 9. 우선 검토할 기존 자산

- `docs/frontend-web/units/FE-WEB-START-002_start-security-easyobjref-and-core-flow.md` (구 Easy 계약, superseded 표기 유지)
- `docs/frontend-web/units/FE-WEB-START-003_production-adapter-and-poc-gate-closure.md` (`G1`–`G7`, 빌드 어댑터)
- `docs/backend/units/BE-PLATFORM-004_pydantic-v2-dto-and-openapi-ssot.md` (HTTP/DTO 정본)
- `scripts/cli/doc_sync_check_pst.py`, `scripts/cli/qa_case_sync_pst.py`

## 10. 인터페이스

- `Api.loadData(context, optionsFactory, params?): Promise<void>` — loader 전용. 생성 factory와 뷰 Query가 같은 key를 공유한다.
- `Api.useGet(optionsFactory, params?, overrides?)` — `client`·`queryFn`·`queryKey` 교체 불가, pending/error/empty/refetch를 non-suspense로 처리한다.
- `Api.usePost(mutationFactory, options?)` — `invalidateKeys`, `successMessage`, `showLoading`, `silentError`. `mutateAsync` 인자는 생성 operation에 있는 `body`·`path`·`query`·허용 헤더만 받으며 retry는 없다. `silentError`로 인라인 처리하는 도메인 오류만 공통 알람에서 제외한다.
- `useAppForm` (`@myweb/ui/form`) / `extendForm` (Showcase 1회 확장) — `schema.parse()` 제출, `onSubmitInvalid` 첫 무효 필드 포커스, `noValidate`, 제출 중 가드.
- Backend 공개 operation: `GET /api/v1/**`, `POST /api/v1/**/{id}/update`, `POST /api/v1/**/{id}/delete`(bodyless). 응답 `{status,message,result,count?,code?,requestId}`.
- BFF: 등록 경로의 비허용 메서드는 405와 `Allow`, 미등록 경로는 404다. bodyless delete는 본문이 없고 `Content-Length`가 없거나 `0`일 때만 허용한다. 잘못된 프레이밍은 415이며 이들 거절에는 upstream 호출이 없다.
- 오류: 언어 지정이 없는 경우 한국어를 기본으로 하고 명시적 영어 선택을 유지한다. 공개 API는 4xx·5xx, 내부 로그인은 계약된 인증 실패만 해당 요청 ID와 일치하는 `{status:false,code,message,requestId}`로 투영한다. 메시지는 앞뒤 공백 제거 후 1~200자다. 리디렉션을 따라가거나 원문을 노출하지 않는다.
- 호출자는 생성 operation이 받는 `body`·`path`·`query`·승인된 `headers`만 전달한다. loader와 뷰가 같은 조회 키를 쓰며 `client`·`fetch`·`baseUrl`·`method`·`queryFn`·`queryKey`를 바꿀 수 없다.

## 11. 데이터 / 상태 규칙

- 서버 상태는 TanStack Query, `QueryClient`는 router/요청 단위다. `QueryCache`·`MutationCache`의 직접 `onError`가 한 번만 알람을 낸다(취소 제외, 동시 요청 loading은 reference count).
- 클라이언트 상태: 스칼라 `useState`, 중첩·목록 `useImmer`, 화면 간 상태는 Zustand `createStore` + Provider(SSR 요청 격리). module singleton·IIFE store는 금지한다.
- SSR 직렬화에는 표시용 projection(`landingMembership`)만 둔다. 세션 키·토큰·쿠키·raw 오류·mutation 변수는 직렬화하지 않는다.
- 비밀번호·재설정 자격은 dehydrated cache·persisted state·telemetry·알림에 남기지 않는다. 요청 종료 후 성공·실패 모두 민감한 mutation 변수와 캐시를 즉시 정리한다.
- 인증·필드 오류는 인라인 한 번, 통신 실패는 공통 알람 한 번으로 표시한다. 취소는 어느 쪽에도 표시하지 않는다. 같은 프로필·origin에서 신원이 바뀌면 발신 탭과 수신 탭 모두 캐시·알림을 비우고 수신 탭은 권한을 다시 확인한다. 독립 프로필의 계정은 영향을 받지 않는다.
- `rem`을 사용한다. `@theme` 기준점은 768/1280/1468px다. `RC-23`의 1–2px 헤어라인(border·outline·ring 폭), `box-shadow` 위치 오프셋(절댓값 1~2px, blur/spread 제외), DPR canvas 물리 좌표만 예외로 둔다.

## 12. 완료 기준

- AC-01: `tanstack-start-rule-preset`·`fastapi-backend-rule-preset`·`db-naming-rule-preset` 3개 preset과 `--all`·`--changed`가 모두 `error=0, warning=0, blocked=0`이고, `biome check . --error-on-warnings`·`eslint --max-warnings 0`·`tsgo --noEmit`가 통과한다. → TC-RCTS-001 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-01))
- AC-02: 공개 업무 operation이 GET/POST만이고 7개 전환 경로(`/{id}/update`, `/{id}/delete`)가 405 비전달·bodyless delete·OpenAPI/SDK diff 0으로 검증된다. → TC-RCTS-002 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-02))
- AC-03: backend 오류가 `{code,message,requestId}`로 정규화되고 BFF가 승인 필드만 투영하며 raw 500 본문(`PRIVATE_FIXTURE_BODY`)이 노출되지 않는다. → TC-RCTS-003 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-03))
- AC-04: `Api.loadData`/`Api.useGet`/`Api.usePost` 3개만 공개되고 캐시 두 곳의 중앙 `{code,message}` 알람과 동시 요청 loading이 유지된다. → TC-RCTS-004 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-04))
- AC-05: SSR 요청마다 `notificationStore`·`landingMembership`(TS-05)·CSP nonce가 격리되고 cross-tab identity reset이 교차 오염 없이 동작한다. → TC-RCTS-005 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-05))
- AC-06: `@myweb/ui/form` 공유 factory + Showcase `extendForm` + Zod `parse()` + 첫 무효 필드 포커스 + 한글 IME `229` 조기 제출 방지가 실제 입력에서 성립한다. → TC-RCTS-006 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-06))
- AC-07: Showcase가 9개 라우트·33개 카탈로그 섹션(`AppFormDocs` `#dataclass` 유지)을 렌더하고 backend 호출·`valtio`가 0건이다. → TC-RCTS-007 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-07))
- AC-08: `rem` 전용 스타일이 `check_ui_artifact.py` CSS 판정을 통과하고 Prove의 접근성·Lighthouse·Web Vitals·coverage budget이 기준을 충족한다. → TC-RCTS-008 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-08))
- AC-09: React Compiler 1.0이 Core 8뷰·Showcase 9뷰와 도달 UI/form 어댑터를 성공적으로 컴파일하고, Core OFF 오프라인 빌드·SBOM에서 `valtio`가 없으며 `--retired valtio`가 통과한다. → TC-RCTS-009 ([시나리오](../../qa/QA-FE-WEB-START-004.md#ac-09))

## 13. 검증

- Go의 명령 검증(저장소 루트의 Bash). 전체 실행은 [시나리오](../../qa/QA-FE-WEB-START-004.md)의 API·화면 절차와 [웹 CI](../../../.github/workflows/frontend-web.yml)의 별도 Nitro 사본 CSS/SSR 및 Core OFF 검사까지 포함한다.

```bash
source ./env.sh
G=/home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py
P=/home/hwi/.hwi/runtimes/hwi-skills/bin/python
"$P" -B "$G" . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn
"$P" -B "$G" . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn
"$P" -B "$G" . --profile docs/hwi-work-profile.md --all --fail-on-warn
"$P" -B "$G" . --profile docs/hwi-work-profile.md --changed --fail-on-warn
python3 scripts/cli/doc_sync_check_pst.py .
python3 scripts/cli/qa_case_sync_pst.py .
python3 -B -m unittest scripts/cli/test_check_ui_artifact.py
pnpm -C frontend-web --filter @myweb/ui run quality
pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated
(cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run --locked python ../frontend-web/packages/api-codegen/export-openapi.py --check)
(cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run --locked pytest -p no:cacheprovider)
pnpm -C frontend-web --filter @myweb/web exec biome check . --error-on-warnings
pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0
pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit
pnpm -C frontend-web --filter @myweb/web exec vitest run
pnpm -C frontend-web --filter @myweb/showcase exec biome check . --error-on-warnings
pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0
pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit
pnpm -C frontend-web --filter @myweb/showcase exec vitest run
VITE_SHOWCASE_URL=http://showcase.localhost:4110 pnpm -C frontend-web --filter @myweb/web run build:prod
pnpm -C frontend-web --filter @myweb/web run compiler:check
APP_ENV=prod SHOWCASE_ORIGIN=http://showcase.localhost:4110 pnpm -C frontend-web --filter @myweb/showcase run build:prod
pnpm -C frontend-web --filter @myweb/showcase run compiler:check
"$P" -B /home/hwi/.omp/agent/skills/hwi-work-harness/scripts/validate_project_adapter.py . --profile docs/hwi-work-profile.md --completion docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md
```

- Doc/QA sync 주의: `doc_sync_check_pst.py`와 `qa_case_sync_pst.py`는 메인 소유 `docs/set/READY-SET-*.md` 3종(큐 14번 행 + 현재 소스 스냅샷 re-pin) 반영 후 오류·경고 0이어야 한다.
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-START-004.md` (TC-RCTS-001 ~ TC-RCTS-009)
- Prove 기대: native `DISPLAY=:0` Chrome에서 320/768/1280/1468·두 테마·키보드·reduced motion을 확인한다. axe 위반 내역과 Lighthouse 접근성 ≥90·성능 ≥80, 단위 테스트 coverage ≥70%, LCP <2.5s·INP <200ms·CLS <0.1·route JS gzip ≤200000 bytes를 각각 기록한다. 정적 스캔은 실측을 대신하지 않는다.

## 14. 리뷰 중점

- `Api` facade가 3개 export로 닫혀 있고 호출자가 client·queryFn·queryKey·method를 바꿀 수 없는지.
- BFF가 승인된 오류 필드만 투영하고 raw upstream 헤더·body·사설 진단을 전달하지 않는지.
- SSR 직렬화에 요청 간 누출(store·세션 projection·nonce)이 없는지.
- 7섹션 마커·`rem`·명명·타입(utility type 금지)·문서 주석이 예외 없이 적용됐는지.
- review candidate 3건(`extractApiError.ts:59`, `dashboard/-view.tsx:46,47`)의 처리 근거가 남았는지.

## 15. 예외 / 에러 / 엣지 케이스

- 취소(`AbortError`/`CanceledError`)는 알림 없이 해당 요청의 로딩만 해제한다. 전역 로딩은 `showLoading`이 켜진 진행 중 요청만 센다.
- 응답 자체가 없는 통신 실패는 로컬 공통 안내만 표시한다. BFF는 비JSON·리디렉션·사설 진단을 안전한 `BFF_<status>`와 요청 ID로 대체한다. 리디렉션은 502로 처리한다. 내부 로그인 오류 메시지는 401/422/429만 허용한다.
- 429는 `Retry-After`를 별도 안전 보조 정보로만 노출한다.
- delete 대상 마지막 페이지·재조회·포커스 복구를 유지한다.
- 한글 IME 조합 중 Enter는 제출하지 않는다(`keyCode === 229` + composition + 80ms 가드).
- 동시 mutation에서 loading은 마지막 요청이 끝날 때까지 유지한다.

## 16. 실행 계약

- 단계: Step 2 (Batch 0–9 순차, 한 writer).
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용. `docs/set/READY-SET-*.md`는 메인 소유다.
- 보고 경계: Batch 종료마다 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤 다음 Batch로 진행한다.
- 2026-12-13 Batch 8: [Go smoke 9/9](../../../output/go-check/fe-web-start-004/go-report.md), [독립 구현 검토](../../../output/review/20261212-step2-fe-web-start-004-review.md), [Check 통과](../../../output/go-check/fe-web-start-004/check-report.md).
- 2026-12-13 Batch 9: [수정분 독립 검토](../../../output/review/20261213-v2-014-batch9-corrections.md) 후 [격리 Prove 9/9 PASS](../../../output/prove/20261213-v2-014-batch9/prove-report.md). [시나리오 및 검증 수치](../../qa/QA-FE-WEB-START-004.md#batch-9) · [원본 근거](../../../output/prove/20261213-v2-014-batch9/evidence-summary.md). Web + Backend 소스 후보는 `0b1299f`이며 운영 컷오버는 포함하지 않는다.
- TC-RCTS-002~006의 가입·중복·요청 제한·계정 변경·쓰기에는 전용 `config.test.ini`와 `mywebtemplate_test` 변경 승인(`MYWEB_TEST_DB_MUTATION_APPROVED=1`)이 필요하다. 승인된 테스트 초기화 절차(`backend/tests/conftest.py`) 후 격리 환경에서 서로 다른 테스트 계정 A/B를 가입시킨다. 동시 fixture 초기화는 금지한다. 승인·계정이 없으면 해당 실행은 BLOCKED다.
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지.
- AC-08의 로컬 Go는 검사기 회귀·무시 제외 규칙·CI 작업 정의·산출물을 확인한다. 실제 커밋·푸시와 원격 CI는 별도 승인 후 Batch 9에서만 검증하며 승인이 없으면 그 증거를 BLOCKED로 기록한다.

## 17. 결정 로그

- 2026-12-12: `tanstack-start-rule-preset`(Base v1.1 + TS Extension v1.0)을 단일 활성 FE preset으로 채택하고 `tanstack-start-frontend-rule-preset`(`TSTART-FE-001`–`050`)을 Legacy로 전환.
- 2026-12-12: 2026-12-07의 Valtio `useEasyObjRef`/`useEasyListRef`/`bind`, `px`-only 스타일, 부분 7섹션 마커 예외를 superseded로 기록. `useState`/`useImmer`/`Zustand`, `rem`-only, 7섹션 필수로 대체.
- 2026-12-12: 공개 HTTP를 GET/POST로 제한하고 `Api.loadData`/`Api.useGet`/`Api.usePost` 3-method facade와 중앙 `{code,message}` 알람을 단일 오류 엔진으로 확정.
- 2026-12-12: Batch 8에서 미사용 `apps/web/src/features/auth/focusInvalidField.ts`를 삭제(참조 0). RC-11 review candidate 3건은 명명·문서화 가치가 있어 유지하고 비차단 근거를 남긴다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/architecture/framework-version-decision.md`
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-START-004.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md` (메인 소유, 14번 행)
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md` (메인 소유, `V2-014`)
