---
schema_version: hwi.qa-scenario/v0
id: QA-FE-WEB-START-004
unit_id: FE-WEB-START-004
type: qa_scenario
domain: frontend-web
name: QA Scenario for FE-WEB-START-004 (React Common v1.1 & TanStack Start v1.0)
status: executed
owner: myweb-template
updated_at: 2026-12-13
links:
  - FE-WEB-START-004
  - FE-WEB-START
  - COMMON-INDEX
---

# QA Scenario: FE-WEB-START-004

- Unit: `docs/frontend-web/units/FE-WEB-START-004_react-common-and-tanstack-start-standard.md` · Step 2 (Batch 0–9)
- [QA master](../ops/qa-master-test-cases.md) · TC-RCTS-001 ~ TC-RCTS-009
- 대상: Core 4100, API 4101, 내부 세션 4102, Core TLS `https://web.localhost:4443`, Showcase `http://showcase.localhost:4110`; `BACKEND_CONFIG=config.test.ini` / `mywebtemplate_test`. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome(`hwiserver-computer-use`)이 screen/mixed Prove를 소유한다. Playwright는 Go smoke 전용이다. 비시각 행은 지정한 command/API/DB 근거를 쓴다. UI 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md).
- 2026-12-13: [Go 실행 행렬](../../output/go-check/fe-web-start-004/go-report.md) 9/9 PASS, [독립 검토 및 Check](../../output/go-check/fe-web-start-004/check-report.md) 통과. 아래 각 행은 해당 단계 종료 시점의 판정이다. Go와 전체 실행의 증거를 구분한다.
- Batch 9 전체 실행은 [Prove 판정](../../output/prove/20261213-v2-014-batch9/prove-report.md)과 [증거 요약](../../output/prove/20261213-v2-014-batch9/evidence-summary.md)에 별도 기록한다. 승인된 측정 도구는 테스트 복사본(`@vitest/coverage-v8` 4.1.8)과 전용 Chrome([axe DevTools](https://chromewebstore.google.com/detail/axe-devtools-web-accessib/lhdoppojpmngadmnindnejefpokejbdd))에만 설치한다. 앱의 의존성·잠금 파일은 바꾸지 않는다.

<a id="batch-9"></a>
## Batch 9 인수 결과 · 2026-12-13

**격리 Prove 9/9 PASS.** Web + Backend 후보 [0b1299f](https://github.com/LeeSeungWhui/MyWebTemplate/commit/0b1299ff78636f1168df75c2c2c221e9f201c90e). [웹 CI](https://github.com/LeeSeungWhui/MyWebTemplate/actions/runs/49052127867) 통과, [백엔드 CI](https://github.com/LeeSeungWhui/MyWebTemplate/actions/runs/49047137672) Python 3.14·3.15 각각 796건 통과. 백엔드와 해당 워크플로는 검증한 `fe7919f` 이후 동일하다. 운영 배포·앱 포팅은 포함하지 않는다.

- 실제 Chrome에서 실패 후 로그인, 업무 생성·수정·새로고침·삭제, 두 계정과 탭 분리, 한글 조합·확정·제출을 검증했다. Showcase는 dev/test/prod마다 9경로·33섹션을 확인했다.
- 5경로 × 4너비 × 2테마를 대조했다. axe 자동 검사 0건, Lighthouse Desktop 3회씩 총 15회에서 성능·접근성 각각 100점. 아래 시간값은 같은 장비의 Chrome Performance 3회 중앙값으로 운영 사용자 통계가 아니다.
- 초기 JS는 응답 본문 기준으로 중복을 제거한 gzip 바이트다. 최초 카탈로그 203,627바이트와 코드 스크롤 영역의 axe Serious 33건을 수정한 뒤 재측정했다. 320px 랜딩 제목도 두 테마에서 한 줄로 확인했다.

| 경로 | 초기 JS (바이트) | LCP (초) | INP (ms) | CLS |
| --- | ---: | ---: | ---: | ---: |
| Core `/` | 157,488 | 0.13 | 40 | 0 |
| Core `/login` | 175,168 | 0.14 | 40 | 0 |
| Core `/dashboard/tasks` | 185,630 | 0.22 | 40 | 0 |
| Showcase `/component` | 192,761 | 0.21 | 32 | 0 |
| Showcase `/sample/form` | 150,632 | 0.15 | 32 | 0 |

라인 커버리지: Core 80.91% (191건 통과), Showcase 79.39% (104건 통과). Compiler는 Core 8뷰·Showcase 9뷰와 도달 컴포넌트·폼을 모두 확인했다. Showcase를 물리적으로 제외한 Core OFF 오프라인 빌드·SBOM·SSR 검사도 통과했다. 전용 DB의 전후 상태 계수는 동일하다. 상세 로그와 마스킹된 화면은 위 로컬 증거 경로에 보관한다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>START-004-AC-01-go-smoke-command | AC-01 | TC-RCTS-001 | go-smoke | command | AC-01: 3개 preset과 `--all`·`--changed`가 `error=0, warning=0, blocked=0`이고 `biome check . --error-on-warnings`·`eslint --max-warnings 0`·`tsgo --noEmit`가 통과한다. | PASS |
| <a id="ac-02"></a>START-004-AC-02-go-smoke-api | AC-02 | TC-RCTS-002 | go-smoke | api | AC-02: 공개 업무 operation이 GET/POST만이고 7개 전환 경로가 405 비전달·bodyless delete·OpenAPI/SDK diff 0으로 검증된다. | PASS |
| <a id="ac-03"></a>START-004-AC-03-go-smoke-api | AC-03 | TC-RCTS-003 | go-smoke | api | AC-03: backend 오류가 `{code,message,requestId}`로 정규화되고 BFF가 승인 필드만 투영하며 raw 500 본문이 노출되지 않는다. | PASS |
| <a id="ac-04"></a>START-004-AC-04-go-smoke-mixed | AC-04 | TC-RCTS-004 | go-smoke | mixed | AC-04: `Api.loadData`/`Api.useGet`/`Api.usePost` 3개만 공개되고 캐시 두 곳의 중앙 `{code,message}` 알람과 동시 요청 loading이 유지된다. | PASS |
| <a id="ac-05"></a>START-004-AC-05-go-smoke-mixed | AC-05 | TC-RCTS-005 | go-smoke | mixed | AC-05: SSR 요청마다 `notificationStore`·`landingMembership`(TS-05)·CSP nonce가 격리되고 cross-tab identity reset이 교차 오염 없이 동작한다. | PASS |
| <a id="ac-06"></a>START-004-AC-06-go-smoke-mixed | AC-06 | TC-RCTS-006 | go-smoke | mixed | AC-06: 공유 factory·`extendForm`·Zod `parse()`·첫 무효 필드 포커스·한글 IME `229` 가드가 실제 입력에서 성립한다. | PASS |
| <a id="ac-07"></a>START-004-AC-07-go-smoke-mixed | AC-07 | TC-RCTS-007 | go-smoke | mixed | AC-07: Showcase가 9개 라우트·33개 카탈로그 섹션(`#dataclass` 유지)을 렌더하고 backend 호출·`valtio`가 0건이다. | PASS |
| <a id="ac-08"></a>START-004-AC-08-go-smoke-command | AC-08 | TC-RCTS-008 | go-smoke | command | AC-08: `rem` 스타일과 RC-23 예외 판정이 검사기 회귀 테스트와 Core ON/OFF·Showcase CSS 및 SSR 검사에서 통과한다. 실측 예산은 아래 full-run에서 별도 판정한다. | PASS |
| <a id="ac-09"></a>START-004-AC-09-go-smoke-command | AC-09 | TC-RCTS-009 | go-smoke | command | AC-09: Compiler 1.0이 Core 8뷰·Showcase 9뷰와 도달 UI/form 어댑터를 컴파일하고, Core OFF 오프라인 빌드·SBOM에 `valtio`가 없으며 `--retired valtio`가 통과한다. | PASS |
| START-004-PROVE-1 | AC-01 | TC-RCTS-001 | full-run | command | 수정본의 커밋 전 `--changed` 증거와 소스 지문을 후보에 대조한다. 깨끗한 후보에서는 001의 `--all` 세 조합과 수동 원장을 검증한다. `not_run`은 통과로 세지 않는다. | PASS |
| START-004-PROVE-2 | AC-02 | TC-RCTS-002 | full-run | api | 격리 API에서 일곱 POST, 거절·소유권·빈 본문 결과를 요청·읽기 기록과 대조한다. | PASS |
| START-004-PROVE-3 | AC-03 | TC-RCTS-003 | full-run | api | 공개/내부 오류의 4xx·5xx 및 언어별 결과와 요청 ID 일치 여부를 남긴다. | PASS |
| START-004-PROVE-4 | AC-04 | TC-RCTS-004 | full-run | mixed | 게스트 `/login` 실패→재시도→성공, 회원 `/dashboard/tasks` 빈 목록→추가→편집→새로고침→삭제와 004의 동시 요청을 검증한다. | PASS |
| START-004-PROVE-5 | AC-05 | TC-RCTS-005 | full-run | mixed | A/B의 동시 SSR 및 A1 로그아웃 후 A2와 B의 보호 URL 재진입 결과를 화면·API로 대조한다. | PASS |
| START-004-PROVE-6 | AC-06 | TC-RCTS-006 | full-run | mixed | 게스트 인증, 회원 설정, Showcase의 실제 키보드·IME 입력과 무효 입력 수정을 화면 및 제출 건수로 확인한다. | PASS |
| START-004-PROVE-7 | AC-07 | TC-RCTS-007 | full-run | mixed | 별도 호스트에서 007의 경로·섹션·데모 조작·초기화와 백엔드 호출 0건을 확인한다. | PASS |
| START-004-PROVE-8 | AC-08 | TC-RCTS-008 | full-run | mixed | 008의 테마·폭·키보드·동작 감소와 접근성·성능·커버리지를 실측하고 원본 결과를 보관한다. | PASS |
| START-004-PROVE-9 | AC-09 | TC-RCTS-009 | full-run | command | 009의 Compiler 도달 집합과 OFF 사본의 의존 트리·라우트·CSS·SSR 결과를 배포 후보와 대조한다. | PASS |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-RCTS-001 | P0 | VT/MANUAL | command | <a id="tc-rcts-001"></a>`source ./env.sh`, HWI Python·rule-gate skill 설치, Node 26/pnpm | 3개 preset으로 `--preset tanstack-start-rule-preset --all`, `--preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all`, `--all`, `--changed`를 각각 `--fail-on-warn`으로 실행하고, 두 앱과 UI의 `biome check . --error-on-warnings`, `eslint src tests --max-warnings 0`, `tsgo --noEmit`, `doc_sync_check_pst.py`, `qa_case_sync_pst.py`, `validate_project_adapter.py`를 확인한다. 앱별 스캔 수와 FE checklist 39개 항목의 판정·경로:행 근거, review candidate별 처리 이유를 남긴다. RC-04 마커, RC-13의 캐시·URL·폼·UI 소유권, RC-14/15의 상태 격리를 대조한다. RC-29 예산 실측은 008 Prove에서 판정한다. | 네 실행 모두 exit 0(`error=0, warning=0, blocked=0`), 두 앱·UI quality/typecheck 및 doc/QA sync 오류·경고 0, 39개 검토 누락 0, 수동 적용 항목 충족, RC/TS 예외 0건. 기존 BE 예외는 변경하지 않는다. | 명령별 exit·`finding_counts`·manual 39·파일 수 JSON |
| TC-RCTS-002 | P0 | VT/PY | api | <a id="tc-rcts-002"></a>격리 backend(4101) + PostgreSQL 17 `mywebtemplate_test`, 승인된 A/B 계정 | 공개 operation에서 `PUT`/`PATCH`/`DELETE`가 0건인지, `/dashboard/{id}/update`, `/dashboard/{id}/delete`, `/profile/me/update`, `/sample/tasks/{id}/update`, `/sample/tasks/{id}/delete`, `/sample/admin/users/{id}/update`, `/sample/admin/settings/update`가 POST 전용인지 확인한다. 7개는 Backend 기준이며 sample은 비운영 API에서만 검증한다. Core BFF에는 같은 origin으로 등록 경로의 구 메서드·미등록 경로·잘못된 경로를 각각 요청한다. dashboard 삭제는 빈 본문(길이 생략 또는 0, JSON 헤더 유무 모두)과 비정상 프레이밍을 비교한다. A의 실재 ID에 B가 update/delete한 뒤 A로 재조회한다. `export-openapi.py --check`와 `verify-generated`를 실행한다. | CORS·업무 GET/POST만, BFF 메서드 거절 405와 `Allow`, 미등록 404, 경로 형식 오류 400, 정상 삭제 성공, nonzero·chunked 415. BFF 자체 거절 시에만 내부 인가·업무 호출 모두 0. B는 404이며 A 데이터 불변, OpenAPI·SDK diff 0. | operation·상태표·upstream 건수·diff·readback(값 마스킹) |
| TC-RCTS-003 | P0 | PY/MANUAL | api | <a id="tc-rcts-003"></a>격리 backend·BFF 및 제어된 오류 응답 | 도메인 422(`AUTH_/DASH_/SAMPLE_422_INVALID_INPUT`), 혼합 422(`VALID_422_REQUEST`), 401/403/404/409/429/500을 확인한다. 언어 헤더 없는 409·422·429와 명시적 영어를 대조한다. 공개 API 및 내부 로그인에서 상관된 정상 오류와 ID 불일치·형식 위반·200자 초과·비JSON·리디렉션·사설 진단(`PRIVATE_FIXTURE_BODY`)을 구별한다. | 기본 한국어, 유효한 영어 선택 유지. 승인된 `{status:false,code,message,requestId}`만 투영, private·no-store, 429 숫자 `Retry-After` 별도 유지. 공개 리디렉션은 502, 원문 500은 `BFF_500`과 요청 ID만 표시. 입력·ctx·stack·SQL·임의 detail 노출 0건. | 상태·언어별 envelope와 요청 ID 일치 여부(값 마스킹) |
| TC-RCTS-004 | P0 | VT/PW | mixed | <a id="tc-rcts-004"></a>Core 빌드, 로그인 폼과 지연 응답 | `src/lib/api/index.ts` 공개 export와 loader/뷰의 동일 factory·key를 확인한다. 로그인 시 네트워크 오류·비JSON 502·인증 거절·취소·정상 성공을 각각 확인한다. `showLoading:true` 지연 요청 2건을 순서를 바꿔 종료한다(성공·실패·취소). 전역 로딩을 끈 tasks 쓰기와 대조한다. 민감한 요청 종료 직후 캐시를 검사한다. `client`·`fetch`·`baseUrl`·`method`·`queryFn`·`queryKey` 교체를 타입과 런타임 양쪽에서 확인한다. | `loadData`/`useGet`/`usePost`만 공개. 통신 실패 공통 알람 1회, 업무 오류 인라인 1회, 취소 안내 0회. 전역 대상 2→1→0, 비대상은 0. 설정한 성공 동작만 invalidate·성공 알림 각 1회, 민감 변수 잔존 0건, 전송 설정 교체 불가. | export·타입 검사 로그, 알람/로딩 건수, 캐시 잔존 건수 |
| TC-RCTS-005 | P0 | VT/PW | mixed | <a id="tc-rcts-005"></a>동일 프로필·origin의 A1/A2 탭과 독립 프로필 B, 동시 SSR | A/B로 같은 보호 URL을 동시에 열어 HTML·stream·dehydrated cache 표식, 요청별 store·nonce와 script 일치, `landingMembership` 표시값만 직렬화되는지 확인한다. A1 로그아웃 후 A2의 변경 이벤트 수신·재검증과 B의 기존 상태를 확인하고 양쪽 보호 URL을 다시 연다. | 계정 간 표식·세션값 노출 0, store·nonce 재사용 0, 표시값은 boolean/null 또는 생략. A1과 A2 모두 캐시·알림 초기화 및 보호 URL 재진입 차단. B는 캐시·알림과 접근 유지. | 두 SSR 응답 비교, 직렬화 키·nonce 대조(값 마스킹), 발신·수신·독립 탭 결과 |
| TC-RCTS-006 | P0 | VT/PW | mixed | <a id="tc-rcts-006"></a>Core 인증 4페이지·설정(프로필·알림·비밀번호), Showcase form/crud/admin, 한글 IME | 공유 `useAppForm`과 `extendForm` 어댑터를 확인한다. 실제 제출값이 `schema.parse()` 결과와 같은지(변환·비밀번호 확인 제외) 대조한다. 빈 값 및 비활성·숨김 필드가 있는 경우의 포커스, 중복 제출, 서버 400 현재 비밀번호 필드, 한글 조합 중 Enter(229+composition+80ms)를 확인한다. | 공유 6개 필드와 제출 버튼·Showcase 확장 6개, ref가 실제 입력에 도달, 폼 `id`/`noValidate`/`preventDefault`/`isSubmitting` 가드, parse 일치, 첫 포커스 가능한 무효 필드 및 서버 오류 필드 포커스, 중복·조기 제출 0, 오류 인라인 표시. | 어댑터 원장·제출 필드명과 변환 일치 여부·포커스/IME 기록·중복 제출 건수 |
| TC-RCTS-007 | P0 | PW/VT | mixed | <a id="tc-rcts-007"></a>Showcase 4110, APP_ENV dev/test/prod, 브라우저·SSR 계측 | 9개 라우트(`/`, `/component`, `/portfolio`, `/sample`, `/sample/dashboard`, `/sample/crud`, `/sample/form`, `/sample/admin`, `/sample/portfolio`)와 33개 카탈로그 섹션을 순회하고 `AppFormDocs` `#dataclass` 앵커·시드 추가/trim/삭제/카운트를 확인한다. 루트 글자 크기를 바꿔 차트 높이만 변경하고 DPR별 렌더링·포인터·키보드 선택과 목차 위치를 대조한다. 모든 데모 조작 중 브라우저 네트워크·SSR 프로세스의 backend/upstream 호출을 계수하고, 의존성·산출물에서 `valtio` 참조를 검색한다. | 9/9 라우트·33/33 섹션 렌더, `#dataclass` 동작 유지, 차트 위치 일치·앵커 가림 0, backend/Core BFF/DB 호출 0, `valtio` 0건, 콘솔 오류 0. | 라우트/섹션 원장·호스트/메서드별 건수·의존성 grep 결과 |
| TC-RCTS-008 | P0 | VT/MANUAL | command | <a id="tc-rcts-008"></a>Core ON/OFF·Showcase 프로덕션 빌드 산출물, `check_ui_artifact.py` | Go에서 `scripts/cli/test_check_ui_artifact.py`가 무시되지 않고 배포 대상 소스에 포함되는지 확인한다. CI의 `python3 -B -m unittest scripts/cli/test_check_ui_artifact.py`와 실제 `css`, `ssr`를 실행한다. RC-23의 1~2px 헤어라인·box-shadow 위치 허용과 blur/spread·미승인 기준점 거부를 구분하고 dialog/backdrop·reduced-motion·token·OFF 격리를 검사한다. Prove에서 320/768/1280/1468·두 테마·키보드·reduced motion, axe·Lighthouse·단위 테스트 coverage와 대표 라우트 실측을 기록한다. | Go: 검사기·CSS/SSR 위반 0. Go에서는 무시 제외와 CI 정의를 확인한다. Prove에서는 커밋·푸시·원격 CI 별도 승인 후 clean checkout에서 테스트 파일 추적과 웹 CI 실행 증거를 확인한다. 승인 없이는 해당 증거가 BLOCKED다. Prove: axe 결과 별도 기록, Lighthouse 접근성 ≥90·성능 ≥80, coverage ≥70%, LCP <2.5s·INP <200ms·CLS <0.1, route JS gzip ≤200000 bytes. | `check_ui_artifact` 로그와 별도 axe·Lighthouse·coverage·Web Vitals·번들 크기 보고서 |
| TC-RCTS-009 | P0 | VT/MANUAL | command | <a id="tc-rcts-009"></a>두 앱 build:prod, 체크아웃 밖 Core OFF 사본, 승인된 lock store | Core·Showcase에서 `compiler:check`를 실행해 정확한 Core 8뷰·Showcase 9뷰와 클라이언트 번들에 도달한 `packages/ui/src/{components,form}` 및 Showcase `src/components`, `controls`, `src/lib/form`의 CompileSuccess를 1:1 대조한다. Showcase를 물리 제외한 OFF 사본에서 `install --offline --frozen-lockfile` → `build:prod` → `compiler:check` → `pnpm list --prod --depth Infinity --json` SBOM을 만들고 `ssr ... --sbom ... --retired valtio`를 실행한다. | CompileError·bailout·빈 도달 집합 0, 8/9 뷰 집합 일치, reached form 어댑터 0 누락, OFF 오프라인 빌드 성공, SBOM·산출물에 `valtio` 및 Showcase/rich 자산 0, consumer OFF 데모 URL 404. | compiler JSON·OFF 빌드 로그·SBOM `--retired` 종료값·자산 검사 |

### 전체 실행 순서

Go smoke 9행 통과와 독립 Check 후에만 시작한다. 001~003의 환경과 API 계약을 먼저 확인하고, 게스트 랜딩 → 004·006의 인증 실패/재시도 → A/B 로그인 → 대시보드 목록·쓰기·새로고침 → 005의 로그아웃·재진입 순으로 수행한다. 007의 Showcase 독립 동작을 확인한 뒤 008의 두 테마·화면 폭별 실측, 009의 배포 산출물을 대조한다. 각 단계의 native 화면·API·DB·command 증거는 구분한다.

### TC-RCTS-008 실측 방법

- 실측은 Prove 전용이다. 두 앱의 배포 후보에서 Core 랜딩·로그인·회원 업무 목록과 Showcase 카탈로그·폼을 대상으로 한다. 환경, URL, 뷰포트와 도구 버전을 기록한다. 새 개발 의존성 추가·버전 변경은 이 작업에서 승인하지 않는다. 도구가 없는 항목은 BLOCKED다.
- 접근성은 native Chrome의 axe DevTools 전체 페이지 검사에서 위반과 대상 요소를 기록한다. Chrome DevTools Lighthouse의 Navigation 모드에서 접근성·성능을 각각 내보낸다. Performance의 Web Vitals에서 새로고침 후 첫 표시, 실제 키보드·클릭 상호작용, 레이아웃 이동을 기록한다. 각 경로에서 동일 조건 3회 측정해 중앙값과 원본을 남긴다.
- 첫 문서 로드 시 내려받은 서로 다른 JS 응답 본문별로 `gzip -n -c FILE | wc -c`를 실행해 경로별 합계를 구한다. 지연 조작 청크는 별도 기록한다.
- 앱별로 `pnpm -C frontend-web --filter @myweb/web exec vitest run --coverage --coverage.provider=v8 --coverage.include='src/**/*.{ts,tsx}' --coverage.exclude='src/routeTree.gen.ts' --coverage.exclude='src/lib/api/generated/**' --coverage.thresholds.lines=70`을 실행한다. Showcase는 필터만 `@myweb/showcase`로 바꾼다. Vitest와 동일 버전의 `@vitest/coverage-v8`이 필요하며 생성물을 뺀 각 앱 소스 전체의 실행 라인 비율을 별도로 판정한다.
### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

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
```

- Go 증거: `output/go-check/fe-web-start-004/`. Prove: `output/prove/<run>/`의 screen/api/db/command 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- DB 변경이 필요한 행(쓰기·계정 변형)은 `MYWEB_TEST_DB_MUTATION_APPROVED=1`의 별도 승인 없이는 BLOCKED다. safe 기본값은 `0`이다.
- 운영 컷오버·live 환경 검증은 `TC-PROVE-004`의 별도 승인 절차이며 이 시나리오의 범위가 아니다.
