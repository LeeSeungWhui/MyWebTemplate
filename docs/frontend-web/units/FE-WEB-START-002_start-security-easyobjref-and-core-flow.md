---
id: FE-WEB-START-002
type: unit
domain: frontend-web
name: TanStack Start CSRF/CSP/BFF, Hop Signature v1, EasyObjRef, Artifact Harness & Core Flow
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
  - frontend-web/packages/eslint-runner/**
  - frontend-web/packages/api-codegen/sdk.mjs
  - frontend-web/apps/web/package.json
  - frontend-web/apps/web/vite.config.ts
  - frontend-web/apps/web/src/start.ts
  - frontend-web/apps/web/src/router.tsx
  - frontend-web/apps/web/src/routes/login/index.tsx
  - frontend-web/apps/web/src/routes/login/-loader.ts
  - frontend-web/apps/web/src/routes/login/-view.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-loader.ts
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-view.tsx
  - frontend-web/apps/web/src/routes/_protected/route.tsx
  - frontend-web/apps/web/src/routes/api/bff.$.ts
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/lib/api/requestTarget.ts
  - frontend-web/apps/web/src/lib/auth/session.ts
  - frontend-web/apps/web/src/server/**
  - frontend-web/apps/web/src/lib/easy/**
  - frontend-web/apps/web/src/features/**
  - frontend-web/packages/ui/src/components/**
  - frontend-web/apps/web/tools/**
  - frontend-web/apps/web/tests/**
  - docs/contracts/hop-signature-v1-vectors.json
entrypoints:
  - /login
  - /dashboard/tasks
  - /api/bff/$
interfaces:
  - ALL /api/bff/$
  - POST /api/v1/auth/login
  - GET /api/v1/dashboard
verification:
  - docs/qa/QA-FE-WEB-START-002.md
  - TC-START-003, TC-START-004, TC-START-005, TC-START-006, TC-ROUTE-001, TC-ROUTE-002
links:
  - FE-WEB-START
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-START-002: TanStack Start CSRF/CSP/BFF, Hop Signature v1, EasyObjRef, Artifact Harness & Core Flow

## 1. 목적

`src/start.ts`, `src/router.tsx`, `src/routes/api/bff.$.ts`, Hop Signature v1 공유 벡터(`docs/contracts/hop-signature-v1-vectors.json`), `src/lib/easy/`(`useEasyObjRef`/`useEasyListRef`/`bind`), 프로덕션 빌드 검증 도구(`tools/{compiler-check,artifact-test}.mjs`) 및 대표 보호 흐름을 **nginx 비노출 격리 포트(`127.0.0.1:4100` / `4101`) + 격리 테스트 DB(`mywebtemplate_test`)** 위에서 구현·검증한다(G1–G5).

## 2. 사용자 시나리오 한 줄 요약

nginx에 노출되지 않는 `127.0.0.1:4100`(Start 프로덕션 빌드)과 `127.0.0.1:4101`(`BACKEND_CONFIG=config.test.ini`, `mywebtemplate_test`)에서 사용자가 로그인→`/dashboard/tasks` 한글 필터→새로고침→로그아웃을 수행하며, CSP nonce·2사용자 SSR 격리·SSRF/CSRF 차단·Hop Signature v1 벡터·React Compiler·EasyObjRef를 모두 통과한다.

## 3. 현재 상태

`FE-WEB-START-001`의 최소 워크스페이스 골격만 존재한다.

## 4. 목표 상태

비노출 격리 포트(`4100/4101`) 프로덕션 빌드(`build:prod`) + `tools/{compiler-check,artifact-test}.mjs` + `docs/contracts/hop-signature-v1-vectors.json` + `G1`–`G5` 전 항목 PASS.

## 5. 포함 범위

- `src/start.ts`: `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })` (`http://127.0.0.1:4100`), `createServerFn` 0개·server function 전면 거부(동일 origin 포함), 요청별 암호학적 CSP nonce 생성·응답 헤더 및 middleware context 설정, HSTS/`frame-ancestors 'none'`/nosniff/Referrer-Policy/`Cache-Control: private, no-store`
- `src/router.tsx`: 요청마다 새 `QueryClient`·SDK transport 생성, 신원 변경 시 캐시 초기화, 토큰/쿠키 dehydration 금지
- Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- `src/routes/api/bff.$.ts`, `src/lib/api/client.ts` (`createIsomorphicFn` 단일 SSR/브라우저 transport 분기) 및 `src/server/{originPolicy,bffTransport,webCookieAuth,logger}.server.ts` (`@tanstack/react-start/server-only` 마커 필수): raw request-target 검증, 고정 `BACKEND_ORIGIN` (`http://127.0.0.1:4101`), method/route/header/cookie allowlist, `redirect: 'manual'`, Hop Signature v1 생성기 + `docs/contracts/hop-signature-v1-vectors.json` 공유 테스트 벡터 검증
- `src/lib/easy/{useEasyObjRef,useEasyListRef,bind}.ts`: Valtio 2.3.2 기반 `const [ui, uiRef] = useEasyObjRef(...)` + `const uiObj = uiRef.current`, `const [task, taskRef] = useEasyListRef(...)` + `const taskList = taskRef.current`, 제어 입력 `{ sync: true }`, `bind(view: Snapshot<T>, editRef, key)`
- 대표 흐름 화면(예외 없는 디렉터리 3파일 규격: `routes/login/{index.tsx,-loader.ts,-view.tsx}`, `routes/_protected/dashboard/tasks/{index.tsx,-loader.ts,-view.tsx}`) + 별도 보호 레이아웃 인프라 `routes/_protected/route.tsx` + Zod 4 `validateSearch` + TanStack Form `schema.parse()` + `loader` `void` 반환
- `vite.config.ts` 기본 프로덕션 빌드(`build:prod`), `tools/compiler-check.mjs`, `tools/artifact-test.mjs`, `tests/artifact/**`, `tests/easy/**` (G1–G5 실제 프로덕션 산출물 검증; 격리 DB `mywebtemplate_test`만 사용)

## 6. 제외 범위

- Nitro vs srvx 2종 비교 ADR 및 최종 어댑터 확정 (`FE-WEB-START-003` 담당)
- `__Host-sid` BFF 세션 전환 (`FE-WEB-AUTH-004`에서 Stage 2 `BE-AUTH-005` 완료 후 연결)
- 전체 인증/대시보드/설정/Showcase 화면 완성 (`F1~F3` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/apps/web/package.json`
- `frontend-web/apps/web/vite.config.ts`
- `frontend-web/apps/web/src/start.ts`
- `frontend-web/apps/web/src/router.tsx`
- `frontend-web/apps/web/src/routes/login/index.tsx`
- `frontend-web/apps/web/src/routes/login/-loader.ts`
- `frontend-web/apps/web/src/routes/login/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-loader.ts`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/route.tsx`
- `frontend-web/apps/web/src/routes/api/bff.$.ts`
- `frontend-web/apps/web/src/lib/api/client.ts`
- `frontend-web/apps/web/src/server/**`
- `frontend-web/apps/web/src/lib/easy/**`
- `frontend-web/apps/web/src/features/**`
- `frontend-web/packages/ui/src/components/**`
- `frontend-web/apps/web/tools/**`
- `frontend-web/apps/web/tests/**`
- `docs/contracts/hop-signature-v1-vectors.json`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-START-002.md`

## 10. 인터페이스

- `ALL /api/bff/$`
- `POST /api/v1/auth/login`
- `GET /api/v1/dashboard`

## 11. 데이터 / 상태 규칙

- Stage 1 PoC 서버는 반드시 `127.0.0.1:4100`(Web) / `127.0.0.1:4101`(BE, 명시 실행: `BACKEND_CONFIG=config.test.ini uvicorn server:app --host 127.0.0.1 --port 4101`)에만 바인드하고 `ss -ltnp`로 `4000/4001/3000` 미바인드를 확인해 운영 nginx(4000/4001/3000) 노출을 원천 차단한다.
- 서버 데이터는 TanStack Query(요청별 `QueryClient`), URL 검색 상태는 Router `validateSearch`(Zod 4), 제출 폼은 TanStack Form + `schema.parse()`, 로컬 UI 상태는 `useEasyObjRef`/`useEasyListRef`만 사용한다.
- Hop Signature v1은 프로필 §5 정규 문자열·base64url HMAC-SHA256 규격을 준수하고 `docs/contracts/hop-signature-v1-vectors.json`으로 FE/BE 호환성을 고정한다.
- 테스트 계정 2개(A/B)는 승인된 격리 테스트 DB(`mywebtemplate_test`)에만 생성하고 live `mywebtemplate` DB에는 절대 접근하지 않는다.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

## 12. 완료 기준

- AC-01(G1): 프로덕션 빌드(`127.0.0.1:4100`) 연속 2회 문서 응답의 CSP nonce가 상이하고 헤더·모든 script nonce가 일치하며 `'unsafe-inline'` 없이 hydration 완료. → TC-START-003 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-01))
- AC-02(G2): 격리 테스트 DB(`mywebtemplate_test`) 계정 A/B 동시 SSR 요청 시 HTML·stream·dehydrated cache 타 사용자 표식 0, 로그아웃 후 잔존 0. → TC-START-004 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-02))
- AC-03(G3): 비정상 경로/점 세그먼트/userinfo/비허용 method/외부 Origin 및 모든 server function 요청 거부 시 upstream 호출 및 자격 전달 0; `docs/contracts/hop-signature-v1-vectors.json` 서명 테스트 벡터 100% 통과. → TC-START-005 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-03))
- AC-04(G4): core 뷰에서 React Compiler `CompileSuccess > 0`, `CompileError = 0`, 예상 밖 bailout 0, 번들에 `react/compiler-runtime` 포함. → TC-START-006 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-04))
- AC-05(G5): `biome`, `eslint --max-warnings 0`(rules disable 0), `tsgo`, `vitest tests/easy`(중첩 쓰기·비관련 미재렌더·`id` 수정), 한글 IME 테스트, `hwi-rule-gate --preset tanstack-start-frontend-rule-preset --all --fail-on-warn` 전부 PASS. → TC-START-006 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-05))
- AC-06: Stage 1 PoC 대표 흐름(로그인→`/dashboard/tasks`→필터→새 탭/새로고침→로그아웃→재진입 거부)이 프로덕션 빌드(`127.0.0.1:4100`)에서 동작. → TC-START-006 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-06))
- AC-07: 로그인·보호 tasks의 페이지 규격, 클라이언트 안전 loader·void 반환, 단일 isomorphic transport, 서버 import 빌드 거부, EasyObj/EasyList 명명·snapshot/변경 경계를 파일별로 판정한다. → TC-ROUTE-001, TC-ROUTE-002, TC-START-006 ([시나리오](../../qa/QA-FE-WEB-START-002.md#ac-07))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && listening=$(ss -ltnH) && ! grep -Eq ':(4000|4001|3000)\b' <<< "$listening" && pnpm -C frontend-web --filter @myweb/web run build:prod && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/web exec vitest run tests/easy && pnpm -C frontend-web --filter @myweb/web run artifact:test headers isolation trust ime
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-START-002.md` (TC-START-003, TC-START-004, TC-START-005, TC-START-006, TC-ROUTE-001, TC-ROUTE-002)
- Prove 기대: 프로덕션 빌드(`127.0.0.1:4100`) 기준 G1–G5 전 항목 자동 증거 및 콘솔/규칙 경고 0건.

## 14. 리뷰 중점

- 포트 `4100/4101` 및 `127.0.0.1` loopback 바인드 준수(운영 nginx 4000/4001 비노출)
- `src/start.ts` 명시 `createCsrfMiddleware` + `/api/bff/$` 수동 CSRF 부착 + Hop Signature v1 공유 벡터 일치
- `bind` 시그니처 `view: Snapshot<T>` (`TSTART-FE-001` 경고 0) 및 `TSTART-FE-048` 준수

## 15. 예외 / 에러 / 엣지 케이스

- 리버스 프록시 뒤에서 Referer가 내부 origin과 비교되는 문제를 `PUBLIC_ORIGIN` 고정 설정으로 차단
- 상위 프록시 리다이렉트(`302`)를 `redirect: 'manual'`로 차단하고 `Location` 미중계
- 한글 IME 조합 중 Enter 키가 폼을 조기 제출하지 않도록 `isComposing` 가드 적용

## 16. 실행 계약

- 단계: Stage 1 (`V2-002`, queue order `2`)
- 소유 경계: 단일 `coder` 워커(테스트 계정 A/B는 승인된 `mywebtemplate_test` DB에만 생성) → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-start-002/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: Stage 1–3 격리 포트 `4100/4101/4102` 및 `hop-signature-v1-vectors.json` 공유 벡터 계약 확정.
- 2026-12-08: Go 구현(`e3115a51-642c-4a35-a72c-ebd492940526`) + 독립 Check 리뷰(`1a8b5c7f-e55d-4c88-8efc-f2c326e68d01`, PASS 0 P0 / 0 P1 / 7 P2) + 메인 최종 검증 완료. 선행 P2-1(ESLint TS 6.0.3 격리 25/25 전체 강제 + `peers check` exit 0) 및 P2-2(SDK `baseUrl: false`) 해소 완료. 비차단 P2-1~P2-6(어댑터 앞단 raw target·`/_serverFn` 차단, `[INEFFECTIVE_DYNAMIC_IMPORT]` 빌드 경고 제거, `MYWEB_TRUST_LOOPBACK_PROXY` 문서화, Zod/CDP IME 보강, Hop 벡터 vitest 추가)은 `V2-003`에서 일괄 정리 인계.

- 2026-12-12: 본 Unit이 도입한 Valtio `useEasyObjRef`/`useEasyListRef`/`bind` 로컬 상태 계약과 raw `ensureQueryData` loader 호출은 **superseded**다. 활성 계약은 `FE-WEB-START-004`의 `useState`/`useImmer`/SSR 격리 Zustand, `Api.loadData`/`useGet`/`usePost` 3-method facade, `@myweb/ui/form` `useAppForm`, GET/POST 공개 HTTP다. Unit ID·경로·CSRF/CSP/BFF/Hop Signature 기록은 역사 증거로 유지한다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-START-002.md`
