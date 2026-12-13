---
id: FE-WEB-START-001
type: unit
domain: frontend-web
name: TanStack Start Workspace Clean Cutover & TS 7/6 Codegen Isolation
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
  - frontend-web/.gitignore
  - frontend-web/package.json
  - frontend-web/pnpm-workspace.yaml
  - frontend-web/pnpm-lock.yaml
  - frontend-web/packages/api-codegen/**
  - frontend-web/apps/web/package.json
  - frontend-web/apps/web/vite.config.ts
  - frontend-web/apps/web/vitest.config.ts
  - frontend-web/apps/web/tsconfig.json
  - frontend-web/apps/web/biome.json
  - frontend-web/apps/web/eslint.config.mjs
  - frontend-web/apps/web/tools/tsgo/**
  - frontend-web/apps/web/public/favicon.png
  - frontend-web/apps/web/src/router.tsx
  - frontend-web/apps/web/src/routeTree.gen.ts
  - frontend-web/apps/web/src/routes/__root.tsx
  - frontend-web/apps/web/src/routes/index.tsx
  - frontend-web/apps/web/src/routes/-loader.ts
  - frontend-web/apps/web/src/routes/-view.tsx
  - frontend-web/apps/web/src/styles/app.css
  - frontend-web/packages/ui/src/components/SkipToContent.tsx
  - frontend-web/packages/ui/src/styles/base.css
  - frontend-web/apps/web/src/lib/api/generated/**
  - frontend-web/apps/web/tests/home.test.tsx
  - docs/contracts/api-v1.openapi.json
entrypoints:
  - /
interfaces:
  - pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated
verification:
  - docs/qa/QA-FE-WEB-START-001.md
  - TC-START-001, TC-START-002, TC-ROUTE-001, TC-ROUTE-002
links:
  - FE-WEB-START
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-START-001: TanStack Start Workspace Clean Cutover & TS 7/6 Codegen Isolation

## 1. 목적

기존 v1 서비스 비활성화(`systemctl disable --now`) 후 `frontend-web/`을 TanStack Start pnpm 워크스페이스(`apps/web` TS 7.0.2 + `packages/api-codegen` TS 6.0.3 격리)로 클린 교체하고, `attachOpenAPI` 기반 완전한 OpenAPI 추출·ignore/심볼릭링크 안전성·단일 HWI 프로필·G6(SDK 재현성)를 검증한다.

## 2. 사용자 시나리오 한 줄 요약

개발자가 기존 v1 서비스가 비활성화된 클린 체크아웃에서 `frontend-web/` pnpm 워크스페이스의 TS 7 앱 타입체크와 TS 6 OpenAPI SDK 재생성(≥50 schemas + POST requestBody)을 충돌 없이 실행하고, install/build 후 untracked 의존성·심볼릭링크 0건 및 Start rule-gate `--all` 0/0/0을 확인한다.

## 3. 현재 상태

`frontend-web/`에 v1 Next.js 16.2.7(JS-only) 코드가 남아 있으며 `archive/v1-next` 태그로 보존되어 있다. `frontend-web/.gitignore`의 루트 고정 `/node_modules`로 인해 하위 워크스페이스 심볼릭링크가 untracked로 노출된다.

## 4. 목표 상태

`frontend-web/`이 `apps/web`(TS 7.0.2 `tsgo`, Vite 8, React 19.3, React Compiler 1.0, Biome, 최소 ESLint)와 `packages/api-codegen`(TS 6.0.3, `@hey-api/openapi-ts`)로 교체되고, `frontend-web/.gitignore` 정비·필수 디렉터리 추적 파일 배치·완전한 `api-v1.openapi.json` 추출·Start 프리셋 `--all` 0/0/0·G6 diff 0을 통과한다.

## 5. 포함 범위

- 착수 전 선행(메인 태스크 수행): `systemctl disable --now mywebtemplate-web.service mywebtemplate-api.service` 실행(재부팅 시 자동 재기동 방지), `ss -ltnp`로 `4000/4001/3000` 미바인드 확인, live `mywebtemplate` 기준선 1차 `pg_dump` 백업(`chmod 600` + `pg_restore --list` 무결성 확인)
- `frontend-web/.gitignore`에 루트 비고정 `node_modules/`, `.output/`, `.tanstack/`, `.nitro/`, `dist/` 추가(심볼릭링크 `IsADirectoryError` 원천 차단)
- `frontend-web/` 기존 Next.js/구 PDF 파일 제거 후 pnpm 워크스페이스(`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`) 구성
- `frontend-web/apps/web/` 최소 부트스트랩(`vite.config.ts` — `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }` 포함, `tsconfig.json`, `biome.json`, `eslint.config.mjs`, Tailwind v4 `src/styles/app.css`, `src/routes/__root.tsx`, 홈 3파일 세트 `src/routes/{index.tsx,-loader.ts,-view.tsx}`, `src/lib/api/generated/`). Core 공통 UI/기본 스타일 경로는 `frontend-web/packages/ui/src/{components,styles}/`다.
- 현행 `backend/` 코드를 수정하지 않고 `BACKEND_CONFIG=config.test.ini` 환경에서 `attachOpenAPI(app, getConfig())` 호출 후 `app.openapi()`(또는 테스트 서버 `/openapi.json`)로 완전한 `docs/contracts/api-v1.openapi.json` 추출 (`components.schemas >= 50` 및 주요 POST `requestBody` 포함 검증)
- `frontend-web/packages/api-codegen/` TS 6.0.3 격리 설정 및 `verify-generated.mjs` 구현 (2회 생성 diff 0, 변경 fixture 실패 검증)

## 6. 제외 범위

- Next.js v1 호환 계층·병행 폴더(`frontend-web/v2`)·이중 프로필 유지
- BFF/CSRF/CSP/EasyObjRef 기능 구현 (`FE-WEB-START-002` 담당)
- Backend 코드 변경 및 `frontend-app/**`

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/.gitignore`
- `frontend-web/package.json`
- `frontend-web/pnpm-workspace.yaml`
- `frontend-web/packages/api-codegen/**`
- `frontend-web/apps/web/package.json`
- `frontend-web/apps/web/vite.config.ts`
- `frontend-web/apps/web/tsconfig.json`
- `frontend-web/apps/web/biome.json`
- `frontend-web/apps/web/eslint.config.mjs`
- `frontend-web/apps/web/src/routes/__root.tsx`
- `frontend-web/apps/web/src/routes/index.tsx`
- `frontend-web/apps/web/src/routes/-loader.ts`
- `frontend-web/apps/web/src/routes/-view.tsx`
- `frontend-web/apps/web/src/styles/app.css`
- `frontend-web/packages/ui/src/components/SkipToContent.tsx`
- `frontend-web/packages/ui/src/styles/base.css`
- `frontend-web/apps/web/src/lib/api/generated/**`
- `docs/contracts/api-v1.openapi.json`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-START-001.md`

## 10. 인터페이스

- `pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated`

## 11. 데이터 / 상태 규칙

- `apps/web`은 TS 7.0.2(`tsgo`)만 사용하고, `packages/api-codegen`은 TS 6.0.3(`tsc`)으로 격리해 `@hey-api/openapi-ts`의 `ts.factory` 호출 충돌을 차단한다.
- `vite.config.ts`에서 `@rolldown/plugin-babel` + `reactCompilerPreset()`을 `@vitejs/plugin-react`보다 앞에 배치한다.
- `eslint.config.mjs`는 `eslint-plugin-react-hooks` 7.x와 `@tanstack/eslint-plugin-query`/`-router`를 warning-as-error(`--max-warnings 0`)로 강제한다.
- `src/lib/api/generated/**`는 G6 diff 검증을 위해 추적(커밋) 유지하되 lint/rule-gate 스캔 대상에서는 제외한다.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

## 12. 완료 기준

- AC-01: `frontend-web/`에서 구 Next.js·`@react-pdf-viewer`·`pdfjs-dist@3.x`가 완전히 제거되고 pnpm workspace frozen install이 성공하며, install/build 후 `git ls-files --others --exclude-standard -- frontend-web`에서 의존성/빌드 산출물이 0건이고 `doc_sync_check_pst.py`/`validate_project_adapter.py`가 `IsADirectoryError` 없이 실행된다. → TC-START-001 ([시나리오](../../qa/QA-FE-WEB-START-001.md#ac-01))
- AC-02: `apps/web`의 `tsgo --version`(7.0.2)과 `api-codegen`의 `tsc --version`(6.0.3)이 격리 동작하며 `tsgo --noEmit`이 0 error로 통과한다. → TC-START-001 ([시나리오](../../qa/QA-FE-WEB-START-001.md#ac-02))
- AC-03: `BACKEND_CONFIG=config.test.ini` + `attachOpenAPI(app, getConfig())`로 추출한 `docs/contracts/api-v1.openapi.json`이 `components.schemas >= 50` 및 `/api/v1/auth/login`·`/api/v1/dashboard` POST `requestBody`를 포함하며, `verify-generated` 2회 실행 diff 0 및 계약 변경 fixture 실패를 통과한다(G6). → TC-START-002 ([시나리오](../../qa/QA-FE-WEB-START-001.md#ac-03))
- AC-04: `biome check .`, `eslint src tests --max-warnings 0`, `hwi-rule-gate --preset tanstack-start-frontend-rule-preset --all --fail-on-warn`이 모두 0 error / 0 warning으로 통과한다. → TC-START-001 ([시나리오](../../qa/QA-FE-WEB-START-001.md#ac-04))
- AC-05: `/`의 3파일, 단일 Route export, props 래퍼, 정적 void loader와 지정 7종 중 존재하는 정확한 한글 섹션 마커(최소 1개·순서 일치)을 route manifest와 소스 대조로 확인한다. Vite importProtection의 두 경로 패턴과 error 설정을 프로덕션 빌드로 검증한다. → TC-ROUTE-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-START-001.md#ac-05))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-START-001.md` (TC-START-001, TC-START-002, TC-ROUTE-001, TC-ROUTE-002)
- Prove 기대: Stage 3(`BE-PLATFORM-005`) 추적 편입 완료 후 클린 체크아웃에서 frozen install, TS 7/6 격리, SDK 재생성 diff 0, Start rule-gate 0/0/0 PASS.

## 14. 리뷰 중점

- TS 6와 TS 7 의존성 호이스팅 충돌 여부
- `frontend-web/.gitignore`가 하위 워크스페이스 `node_modules/`·`.output/`·`.tanstack/`·`.nitro/`·`dist/`를 모두 무시해 `git ls-files --others` 심볼릭링크 크래시가 없는지
- `api-v1.openapi.json`이 `attachOpenAPI`를 거쳐 `components.schemas >= 50`과 POST `requestBody`를 온전히 포함하는지

## 15. 예외 / 에러 / 엣지 케이스

- pnpm hoisting으로 `packages/api-codegen`이 루트 TS 7을 잘못 참조하는 경우 패키지 로컬 resolution으로 차단
- 필수 룰게이트 폴더가 비어 있어 클린 체크아웃에서 누락되지 않도록 추적 파일 1개 이상 유지

## 16. 실행 계약

- 단계: Stage 1 (`V2-001`, queue order `1`)
- 소유 경계: 단일 `coder` 워커(사전 `systemctl disable --now`는 메인 태스크 수행) → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-start-001/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: Next v1은 `archive/v1-next` 태그 보존, `systemctl disable --now` 후 `frontend-web/` 클린 교체 확정.
- 2026-12-07: `attachOpenAPI` 호출 기반 완전한 OpenAPI 추출 계약으로 보정.
- 2026-12-08: Go 구현(`4b26d7a4-54d4-4aeb-bbdc-290e79af7a4b`) + 독립 Check 리뷰(`9b3a9199-0d36-4beb-a9ca-a309b9680d4f`, PASS 0 P0 / 0 P1 / 5 P2) + 메인 최종 검증 완료. 비차단 P2-1(ESLint Babel 파서 `no-void-query-fn`·TS 7 peer 정리) 및 P2-2(`sdk.mjs` `baseUrl: false`)는 Query·transport 도입 전 `V2-002` 착수 시 함께 처리. `tools/tsgo`는 TS 7.0.2 `tsc` 바이너리 shim, Vitest는 Start/Compiler 플러그인과 분리 구성됨을 기록.

- 2026-12-12: FE 규칙 정본을 `tanstack-start-rule-preset`(React Common Base v1.1 `RC-00`–`RC-29` + TanStack Start Extension v1.0 `TS-01`–`TS-10`)으로 전환했다. 본 Unit의 `TSTART-FE-032`/`TSTART-FE-036` 서술은 그 시점의 역사 기록이며, 활성 계약과 후속 Batch 경계는 `FE-WEB-START-004`가 소유한다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-START-001.md`
