# QA Master Test Cases (Web + Backend)

활성 [v2 큐](../set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md)는 14개 Unit이다. V2-001~013의 과거 실행 기록은 당시 기준으로 보존한다. 추가된 V2-014(`FE-WEB-START-004`)의 AC-01~09는 `TC-RCTS-001`~`TC-RCTS-009`로 새로 검증한다. 맨 뒤 v1 카탈로그는 역사 자료이며 v2 증거가 아니다. `frontend-app/**`는 보류한다.

## Execution Baseline

- 2026-12-12 supersede: V2-001~013의 실행 기준과 `TC-START-*`, `TC-ROUTE-*`, `TC-SHOWCASE-*` 등 당시 케이스 본문은 이력이다. 아래 50개 규칙 원장은 과거 실행에만 해당한다. 새 표준은 V2-014의 `TC-RCTS-001`~`009`로 별도 검증한다.

- `source ./env.sh` 필수. Core 4100/API 4101/private 4102, Core TLS `https://web.localhost:4443`, 별도 Showcase `http://showcase.localhost:4110`. Stage 1~3은 운영 nginx/DB 미사용.
- Backend는 PROD 동작 시험도 `BACKEND_CONFIG=config.test.ini`; DB는 PostgreSQL 17 `mywebtemplate_test` 단일 스토어(2026-12-08 사용자 결정으로 Redis/Valkey 미사용). `MYWEB_TEST_DB_MUTATION_APPROVED=0` safe와 승인된 `=1` PG 통합(수집>0, skip 0)을 분리한다.
- 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. BE tests와 적용 gate는 Unit/프로필 참조. doc_sync·qa_case_sync는 문서 검사일 뿐 제품 PASS가 아니다.
- 2026-12-12 표준: FE 규칙 정본은 `tanstack-start-rule-preset`(React Common Base v1.1 + TanStack Start Extension v1.0, 유효 40 IDs / checklist 39) 하나이고 `tanstack-start-frontend-rule-preset`은 Legacy다. `biome check . --error-on-warnings`, `eslint src tests --max-warnings 0`, `tsgo --noEmit`를 품질 기준으로 쓰고, Core OFF SBOM은 `check_ui_artifact.py ssr ... --retired valtio`로 `valtio` 부재를 확인한다. 공개 업무 HTTP는 GET/POST, loader는 `Api.loadData`, 조회·쓰기는 `Api.useGet`/`Api.usePost`, 폼은 `@myweb/ui/form` `useAppForm`(+Showcase `extendForm`), 상태는 `useState`/`useImmer`/SSR 격리 Zustand, 단위는 `rem` 전용이다.
- 각 실제 기록에는 case/AC, 단계·실행 방식, 대상/fixture, 조작, 결과, 증거 경로, BLOCKED 사유를 쓴다. 필수 Go smoke 미실행/실패는 Check를 막고 full-run NOT_RUN은 이후 Prove에서 별도로 닫는다.
- `PASS`=증거 있는 기대 충족, `FAIL`=제품 불일치, `BLOCKED`=환경/승인 미충족, `SKIPPED`=승인된 제외만, `NOT_RUN`=미실행. 준비된 설계 참조가 없으면 `docs/frontend-web/page-design-spec.md`의 양쪽 테마·반응형·포커스 기준을 따른다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.

## AC Traceability (Unit ↔ Case)

| Unit | AC 범위 | 커버 케이스 |
| --- | --- | --- |
| FE-WEB-START-001 | AC-01~05 | TC-START-001, TC-START-002, TC-ROUTE-001, TC-ROUTE-002 |
| FE-WEB-START-002 | AC-01~07 | TC-START-003, TC-START-004, TC-START-005, TC-START-006, TC-ROUTE-001, TC-ROUTE-002 |
| FE-WEB-START-003 | AC-01~03 | TC-START-007, TC-ROUTE-001, TC-ROUTE-002 |
| BE-PLATFORM-002 | AC-01~04 | TC-BEASYNC-001, TC-BEASYNC-002 |
| BE-PLATFORM-003 | AC-01~04 | TC-BEASYNC-003, TC-BEASYNC-004 |
| BE-AUTH-004 | AC-01~05 | TC-BEASYNC-005, TC-BEASYNC-006, TC-BEASYNC-007 |
| BE-PLATFORM-004 | AC-01~04 | TC-BEASYNC-008, TC-BEASYNC-009, TC-ROUTE-002 |
| BE-AUTH-005 | AC-01~04 | TC-BFFSID-001, TC-BFFSID-002 |
| FE-WEB-AUTH-004 | AC-01~09 | TC-BFFSID-003, TC-VAUTH-003, TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004, TC-BFFSID-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-002, TC-ROUTE-001 |
| FE-WEB-DASHBOARD-002 | AC-01~07 | TC-VDASH-001, TC-VDASH-002, TC-VDASH-003, TC-VDASH-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-001, TC-ROUTE-002 |
| FE-WEB-PUBLIC-002 | AC-01~06 | TC-SHOWCASE-001, TC-SHOWCASE-003, TC-SHOWCASE-002, TC-SHOWCASE-004, TC-ROUTE-001, TC-ROUTE-002, TC-THEME-001 |
| BE-PLATFORM-005 | AC-01~04 | TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002 |
| FE-WEB-RELEASE-001 | AC-01~05 | TC-PROVE-001, TC-PROVE-002, TC-PROVE-003, TC-PROVE-004, TC-RELEASE-001 |
| FE-WEB-START-004 | AC-01~09 | TC-RCTS-001, TC-RCTS-002, TC-RCTS-003, TC-RCTS-004, TC-RCTS-005, TC-RCTS-006, TC-RCTS-007, TC-RCTS-008, TC-RCTS-009 |

| Queue | Unit | AC | TC | 시나리오 실행 행 |
| --- | --- | --- | --- | --- |
| V2-001 | FE-WEB-START-001 | AC-01 | TC-START-001 | [QA-FE-WEB-START-001#AC-01](../qa/QA-FE-WEB-START-001.md#ac-01) |
| V2-001 | FE-WEB-START-001 | AC-02 | TC-START-001 | [QA-FE-WEB-START-001#AC-02](../qa/QA-FE-WEB-START-001.md#ac-02) |
| V2-001 | FE-WEB-START-001 | AC-03 | TC-START-002 | [QA-FE-WEB-START-001#AC-03](../qa/QA-FE-WEB-START-001.md#ac-03) |
| V2-001 | FE-WEB-START-001 | AC-04 | TC-START-001 | [QA-FE-WEB-START-001#AC-04](../qa/QA-FE-WEB-START-001.md#ac-04) |
| V2-001 | FE-WEB-START-001 | AC-05 | TC-ROUTE-001, TC-ROUTE-002 | [QA-FE-WEB-START-001#AC-05](../qa/QA-FE-WEB-START-001.md#ac-05) |
| V2-002 | FE-WEB-START-002 | AC-01 | TC-START-003 | [QA-FE-WEB-START-002#AC-01](../qa/QA-FE-WEB-START-002.md#ac-01) |
| V2-002 | FE-WEB-START-002 | AC-02 | TC-START-004 | [QA-FE-WEB-START-002#AC-02](../qa/QA-FE-WEB-START-002.md#ac-02) |
| V2-002 | FE-WEB-START-002 | AC-03 | TC-START-005 | [QA-FE-WEB-START-002#AC-03](../qa/QA-FE-WEB-START-002.md#ac-03) |
| V2-002 | FE-WEB-START-002 | AC-04 | TC-START-006 | [QA-FE-WEB-START-002#AC-04](../qa/QA-FE-WEB-START-002.md#ac-04) |
| V2-002 | FE-WEB-START-002 | AC-05 | TC-START-006 | [QA-FE-WEB-START-002#AC-05](../qa/QA-FE-WEB-START-002.md#ac-05) |
| V2-002 | FE-WEB-START-002 | AC-06 | TC-START-006 | [QA-FE-WEB-START-002#AC-06](../qa/QA-FE-WEB-START-002.md#ac-06) |
| V2-002 | FE-WEB-START-002 | AC-07 | TC-ROUTE-001, TC-ROUTE-002, TC-START-006 | [QA-FE-WEB-START-002#AC-07](../qa/QA-FE-WEB-START-002.md#ac-07) |
| V2-003 | FE-WEB-START-003 | AC-01 | TC-START-007 | [QA-FE-WEB-START-003#AC-01](../qa/QA-FE-WEB-START-003.md#ac-01) |
| V2-003 | FE-WEB-START-003 | AC-02 | TC-START-007 | [QA-FE-WEB-START-003#AC-02](../qa/QA-FE-WEB-START-003.md#ac-02) |
| V2-003 | FE-WEB-START-003 | AC-03 | TC-START-007, TC-ROUTE-001, TC-ROUTE-002 | [QA-FE-WEB-START-003#AC-03](../qa/QA-FE-WEB-START-003.md#ac-03) |
| V2-004 | BE-PLATFORM-002 | AC-01 | TC-BEASYNC-001 | [QA-BE-PLATFORM-002#AC-01](../qa/QA-BE-PLATFORM-002.md#ac-01) |
| V2-004 | BE-PLATFORM-002 | AC-02 | TC-BEASYNC-002 | [QA-BE-PLATFORM-002#AC-02](../qa/QA-BE-PLATFORM-002.md#ac-02) |
| V2-004 | BE-PLATFORM-002 | AC-03 | TC-BEASYNC-002 | [QA-BE-PLATFORM-002#AC-03](../qa/QA-BE-PLATFORM-002.md#ac-03) |
| V2-004 | BE-PLATFORM-002 | AC-04 | TC-BEASYNC-001 | [QA-BE-PLATFORM-002#AC-04](../qa/QA-BE-PLATFORM-002.md#ac-04) |
| V2-005 | BE-PLATFORM-003 | AC-01 | TC-BEASYNC-003 | [QA-BE-PLATFORM-003#AC-01](../qa/QA-BE-PLATFORM-003.md#ac-01) |
| V2-005 | BE-PLATFORM-003 | AC-02 | TC-BEASYNC-003 | [QA-BE-PLATFORM-003#AC-02](../qa/QA-BE-PLATFORM-003.md#ac-02) |
| V2-005 | BE-PLATFORM-003 | AC-03 | TC-BEASYNC-004 | [QA-BE-PLATFORM-003#AC-03](../qa/QA-BE-PLATFORM-003.md#ac-03) |
| V2-005 | BE-PLATFORM-003 | AC-04 | TC-BEASYNC-004 | [QA-BE-PLATFORM-003#AC-04](../qa/QA-BE-PLATFORM-003.md#ac-04) |
| V2-006 | BE-AUTH-004 | AC-01 | TC-BEASYNC-005 | [QA-BE-AUTH-004#AC-01](../qa/QA-BE-AUTH-004.md#ac-01) |
| V2-006 | BE-AUTH-004 | AC-02 | TC-BEASYNC-005 | [QA-BE-AUTH-004#AC-02](../qa/QA-BE-AUTH-004.md#ac-02) |
| V2-006 | BE-AUTH-004 | AC-03 | TC-BEASYNC-006 | [QA-BE-AUTH-004#AC-03](../qa/QA-BE-AUTH-004.md#ac-03) |
| V2-006 | BE-AUTH-004 | AC-04 | TC-BEASYNC-006 | [QA-BE-AUTH-004#AC-04](../qa/QA-BE-AUTH-004.md#ac-04) |
| V2-006 | BE-AUTH-004 | AC-05 | TC-BEASYNC-007 | [QA-BE-AUTH-004#AC-05](../qa/QA-BE-AUTH-004.md#ac-05) |
| V2-007 | BE-PLATFORM-004 | AC-01 | TC-BEASYNC-008 | [QA-BE-PLATFORM-004#AC-01](../qa/QA-BE-PLATFORM-004.md#ac-01) |
| V2-007 | BE-PLATFORM-004 | AC-02 | TC-BEASYNC-009 | [QA-BE-PLATFORM-004#AC-02](../qa/QA-BE-PLATFORM-004.md#ac-02) |
| V2-007 | BE-PLATFORM-004 | AC-03 | TC-BEASYNC-008 | [QA-BE-PLATFORM-004#AC-03](../qa/QA-BE-PLATFORM-004.md#ac-03) |
| V2-007 | BE-PLATFORM-004 | AC-04 | TC-BEASYNC-009, TC-ROUTE-002 | [QA-BE-PLATFORM-004#AC-04](../qa/QA-BE-PLATFORM-004.md#ac-04) |
| V2-008 | BE-AUTH-005 | AC-01 | TC-BFFSID-001 | [QA-BE-AUTH-005#AC-01](../qa/QA-BE-AUTH-005.md#ac-01) |
| V2-008 | BE-AUTH-005 | AC-02 | TC-BFFSID-001 | [QA-BE-AUTH-005#AC-02](../qa/QA-BE-AUTH-005.md#ac-02) |
| V2-008 | BE-AUTH-005 | AC-03 | TC-BFFSID-001, TC-BFFSID-002 | [QA-BE-AUTH-005#AC-03](../qa/QA-BE-AUTH-005.md#ac-03) |
| V2-008 | BE-AUTH-005 | AC-04 | TC-BFFSID-002 | [QA-BE-AUTH-005#AC-04](../qa/QA-BE-AUTH-005.md#ac-04) |
| V2-009 | FE-WEB-AUTH-004 | AC-01 | TC-BFFSID-003 | [QA-FE-WEB-AUTH-004#AC-01](../qa/QA-FE-WEB-AUTH-004.md#ac-01) |
| V2-009 | FE-WEB-AUTH-004 | AC-02 | TC-BFFSID-003, TC-VAUTH-003 | [QA-FE-WEB-AUTH-004#AC-02](../qa/QA-FE-WEB-AUTH-004.md#ac-02) |
| V2-009 | FE-WEB-AUTH-004 | AC-03 | TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004 | [QA-FE-WEB-AUTH-004#AC-03](../qa/QA-FE-WEB-AUTH-004.md#ac-03) |
| V2-009 | FE-WEB-AUTH-004 | AC-04 | TC-BFFSID-004 | [QA-FE-WEB-AUTH-004#AC-04](../qa/QA-FE-WEB-AUTH-004.md#ac-04) |
| V2-009 | FE-WEB-AUTH-004 | AC-05 | TC-BFFSID-003 | [QA-FE-WEB-AUTH-004#AC-05](../qa/QA-FE-WEB-AUTH-004.md#ac-05) |
| V2-009 | FE-WEB-AUTH-004 | AC-06 | TC-BFFSID-004 | [QA-FE-WEB-AUTH-004#AC-06](../qa/QA-FE-WEB-AUTH-004.md#ac-06) |
| V2-009 | FE-WEB-AUTH-004 | AC-07 | TC-VAUTH-005 | [QA-FE-WEB-AUTH-004#AC-07](../qa/QA-FE-WEB-AUTH-004.md#ac-07) |
| V2-009 | FE-WEB-AUTH-004 | AC-08 | TC-THEME-001, TC-ROUTE-002 | [QA-FE-WEB-AUTH-004#AC-08](../qa/QA-FE-WEB-AUTH-004.md#ac-08) |
| V2-009 | FE-WEB-AUTH-004 | AC-09 | TC-ROUTE-001, TC-ROUTE-002 | [QA-FE-WEB-AUTH-004#AC-09](../qa/QA-FE-WEB-AUTH-004.md#ac-09) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-01 | TC-VDASH-001 | [QA-FE-WEB-DASHBOARD-002#AC-01](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-01) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-02 | TC-VDASH-002 | [QA-FE-WEB-DASHBOARD-002#AC-02](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-02) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-03 | TC-VDASH-002, TC-VDASH-003 | [QA-FE-WEB-DASHBOARD-002#AC-03](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-03) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-04 | TC-VDASH-003 | [QA-FE-WEB-DASHBOARD-002#AC-04](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-04) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-05 | TC-VDASH-004 | [QA-FE-WEB-DASHBOARD-002#AC-05](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-05) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-06 | TC-VAUTH-005, TC-THEME-001 | [QA-FE-WEB-DASHBOARD-002#AC-06](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-06) |
| V2-010 | FE-WEB-DASHBOARD-002 | AC-07 | TC-ROUTE-001, TC-ROUTE-002 | [QA-FE-WEB-DASHBOARD-002#AC-07](../qa/QA-FE-WEB-DASHBOARD-002.md#ac-07) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-01 | TC-SHOWCASE-001 | [QA-FE-WEB-PUBLIC-002#AC-01](../qa/QA-FE-WEB-PUBLIC-002.md#ac-01) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-02 | TC-SHOWCASE-001, TC-SHOWCASE-003 | [QA-FE-WEB-PUBLIC-002#AC-02](../qa/QA-FE-WEB-PUBLIC-002.md#ac-02) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-03 | TC-SHOWCASE-002, TC-SHOWCASE-003 | [QA-FE-WEB-PUBLIC-002#AC-03](../qa/QA-FE-WEB-PUBLIC-002.md#ac-03) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-04 | TC-SHOWCASE-004 | [QA-FE-WEB-PUBLIC-002#AC-04](../qa/QA-FE-WEB-PUBLIC-002.md#ac-04) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-05 | TC-ROUTE-001, TC-ROUTE-002, TC-SHOWCASE-003 | [QA-FE-WEB-PUBLIC-002#AC-05](../qa/QA-FE-WEB-PUBLIC-002.md#ac-05) |
| V2-011 | FE-WEB-PUBLIC-002 | AC-06 | TC-THEME-001, TC-ROUTE-002 | [QA-FE-WEB-PUBLIC-002#AC-06](../qa/QA-FE-WEB-PUBLIC-002.md#ac-06) |
| V2-012 | BE-PLATFORM-005 | AC-01 | TC-BEASYNC-010 | [QA-BE-PLATFORM-005#AC-01](../qa/QA-BE-PLATFORM-005.md#ac-01) |
| V2-012 | BE-PLATFORM-005 | AC-02 | TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002 | [QA-BE-PLATFORM-005#AC-02](../qa/QA-BE-PLATFORM-005.md#ac-02) |
| V2-012 | BE-PLATFORM-005 | AC-03 | TC-BEASYNC-010 | [QA-BE-PLATFORM-005#AC-03](../qa/QA-BE-PLATFORM-005.md#ac-03) |
| V2-012 | BE-PLATFORM-005 | AC-04 | TC-BEASYNC-010 | [QA-BE-PLATFORM-005#AC-04](../qa/QA-BE-PLATFORM-005.md#ac-04) |
| V2-013 | FE-WEB-RELEASE-001 | AC-01 | TC-PROVE-001 | [QA-FE-WEB-RELEASE-001#AC-01](../qa/QA-FE-WEB-RELEASE-001.md#ac-01) |
| V2-013 | FE-WEB-RELEASE-001 | AC-02 | TC-PROVE-002 | [QA-FE-WEB-RELEASE-001#AC-02](../qa/QA-FE-WEB-RELEASE-001.md#ac-02) |
| V2-013 | FE-WEB-RELEASE-001 | AC-03 | TC-PROVE-003 | [QA-FE-WEB-RELEASE-001#AC-03](../qa/QA-FE-WEB-RELEASE-001.md#ac-03) |
| V2-013 | FE-WEB-RELEASE-001 | AC-04 | TC-PROVE-004 | [QA-FE-WEB-RELEASE-001#AC-04](../qa/QA-FE-WEB-RELEASE-001.md#ac-04) |
| V2-013 | FE-WEB-RELEASE-001 | AC-05 | TC-RELEASE-001 | [QA-FE-WEB-RELEASE-001#AC-05](../qa/QA-FE-WEB-RELEASE-001.md#ac-05) |
| V2-014 | FE-WEB-START-004 | AC-01 | TC-RCTS-001 | [QA-FE-WEB-START-004#AC-01](../qa/QA-FE-WEB-START-004.md#ac-01) |
| V2-014 | FE-WEB-START-004 | AC-02 | TC-RCTS-002 | [QA-FE-WEB-START-004#AC-02](../qa/QA-FE-WEB-START-004.md#ac-02) |
| V2-014 | FE-WEB-START-004 | AC-03 | TC-RCTS-003 | [QA-FE-WEB-START-004#AC-03](../qa/QA-FE-WEB-START-004.md#ac-03) |
| V2-014 | FE-WEB-START-004 | AC-04 | TC-RCTS-004 | [QA-FE-WEB-START-004#AC-04](../qa/QA-FE-WEB-START-004.md#ac-04) |
| V2-014 | FE-WEB-START-004 | AC-05 | TC-RCTS-005 | [QA-FE-WEB-START-004#AC-05](../qa/QA-FE-WEB-START-004.md#ac-05) |
| V2-014 | FE-WEB-START-004 | AC-06 | TC-RCTS-006 | [QA-FE-WEB-START-004#AC-06](../qa/QA-FE-WEB-START-004.md#ac-06) |
| V2-014 | FE-WEB-START-004 | AC-07 | TC-RCTS-007 | [QA-FE-WEB-START-004#AC-07](../qa/QA-FE-WEB-START-004.md#ac-07) |
| V2-014 | FE-WEB-START-004 | AC-08 | TC-RCTS-008 | [QA-FE-WEB-START-004#AC-08](../qa/QA-FE-WEB-START-004.md#ac-08) |
| V2-014 | FE-WEB-START-004 | AC-09 | TC-RCTS-009 | [QA-FE-WEB-START-004#AC-09](../qa/QA-FE-WEB-START-004.md#ac-09) |

## v2 실행 케이스

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-START-001 | P0 | VT | command | <a id="tc-start-001"></a>v1 서비스 중지·백업 완료, Node 26/pnpm 워크스페이스 | frozen install 후 앱 TS 7.0.2·codegen TS 6.0.3 버전, tsgo·Biome·ESLint·Start --all, untracked 산출물/심볼릭링크와 두 문서 검사기 실행을 확인한다. | Next/구 PDF 의존성·untracked 빌드/의존성 0, 검사기 crash 0, lint/type/preset 0/0. | 버전·install/검사 로그·gate JSON |
| TC-START-002 | P0 | VT | command | <a id="tc-start-002"></a>BACKEND_CONFIG=config.test.ini; Stage 1은 attachOpenAPI(app, getConfig()) 적용 | 스키마를 추출하고 SDK 두 번 생성, 별도 변경 fixture로 verify-generated의 실패를 확인한다. | ≥50 schemas, /api/v1/dashboard 및 현행 login POST requestBody(Stage 1 /api/v1/auth/login, BE-AUTH-005 이후 /api/v1/auth/app/login), 재생성 diff 0, 변경 fixture 비영 종료. | 스키마 개수·requestBody·diff·exit |
| TC-START-003 | P0 | VT/PW | mixed | <a id="tc-start-003"></a>Stage 1 Core 격리 프로덕션 빌드(이 단계는 Core만 검증) | Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. 동시 두 SSR 응답의 CSP와 모든 script nonce·보안 헤더를 비교하고 hydration한다. | 매 요청 nonce가 다르고 헤더와 일치, unsafe-inline 없음, HSTS·frame-ancestors·nosniff·private/no-store 및 콘솔 오류 0. | 값 마스킹한 헤더 비교·hydration 로그 |
| TC-START-004 | P0 | VT/PW | mixed | <a id="tc-start-004"></a>격리 계정 A/B 및 프로덕션 빌드 | 같은 보호 URL을 두 계정으로 동시에 SSR한 뒤 A 로그아웃 후 다시 연다. | HTML·stream·dehydrated cache의 타 계정 표식 0, 로그아웃 잔존 0. | 교차 응답 비교와 로그아웃 기록 |
| TC-START-005 | P0 | VT/PY | api | <a id="tc-start-005"></a>Stage 1 허용 경계 회귀 fixture와 계측 가능한 격리 upstream | 정책 밖 요청·Origin과 모든 server function 요청(같은 origin 포함)이 거부되는지, Core start.ts의 명시 CSRF 등록·createServerFn 0개와 신뢰한 프록시의 PUBLIC_ORIGIN 정상 흐름, FE Hop Signature 공유 벡터를 확인한다. | 거부 요청 upstream·자격 전달 0, 정상 흐름과 공유 벡터 100% 통과. | 전송 건수·상태표·벡터 결과 |
| TC-START-006 | P0 | VT/PW | mixed | <a id="tc-start-006"></a>Stage 1 build:prod, 격리 계정, IME | compiler:check·Vitest easy·ESLint/tsgo를 실행한다. 객체/목록 factory, `ui/uiRef/uiObj`, `task/taskRef/taskList`, 중첩 쓰기·id 수정·비관련 뷰 재렌더를 검사하고 로그인→tasks→한글 필터→새 탭/새로고침→로그아웃→재진입을 조작한다. | CompileSuccess>0, CompileError·예상 밖 bailout·rules disable 0, compiler runtime 포함, IME 조기 submit 없음·Zod parse 변환 일치, 재진입 거부. | compiler JSON·도구 로그·필터/세션 기록 |
| TC-START-007 | P0 | VT/PW | mixed | <a id="tc-start-007"></a>Nitro·srvx 프로덕션 산출물과 격리 Stage 1 backend | 두 서버의 자산·stream·복수 Set-Cookie·nonce·SIGTERM drain과 대표 로그인→필터→로그아웃을 비교한다. 선택한 build:prod에서 G1~G7과 Start --all·수동 ledger를 닫는다. | 통과 어댑터를 ADR에 고정(동률 Nitro), poc-gate-verdict.json all_passed:true 전 Stage 2 금지. | 두 어댑터 비교표·ADR·경고 0·게이트 JSON |
| TC-BEASYNC-001 | P0 | PY | command | <a id="tc-beasync-001"></a>Python 3.14/3.15, uv, config.test.ini | 단일 lock 양쪽 uv sync --locked, 패키지 무결성/취약점·ruff·ty·safe pytest, 담당 server/UserAccessLog/Middleware gate를 실행한다. | 두 런타임 설치 가능, 11개 기존 위반 해소, lint/type/changed gate 0/0. | 버전·패키지·테스트·gate 로그 |
| TC-BEASYNC-002 | P0 | PY | mixed | <a id="tc-beasync-002"></a>모든 모드에 BACKEND_CONFIG=config.test.ini; 운영 연결 금지 | lifespan·shutdown, /healthz·/readyz, port=4101, APP_ENV=prod의 /docs·/redoc·/openapi.json을 확인한다. 지원하는 모든 APP_ENV에서 startup(`BE-PLATFORM-002`)과 Alembic(`BE-PLATFORM-003` AC-01 연동 인계) 양쪽에 non-_test 이름을 승인 env 없이 주고 연결 전에 거부되는지 확인한다. | 구 이벤트 API 0, 정상 lifecycle·격리 바인드, PROD 문서 404, 두 진입점 모두 연결 시도 0. | API 상태표·lifecycle 및 Alembic command·연결시도 건수 |
| TC-BEASYNC-003 | P0 | PY | db | <a id="tc-beasync-003"></a>승인된 빈 mywebtemplate_test PG17, myweb_migrator | 0001_v2_initial과 구 SQL/T_TEST_TRANSACTION 포함 여부, upgrade head·alembic check, 서비스·시드 런타임 DDL 및 Database/Transaction/DashboardService changed gate를 확인한다. | schema drift·런타임 DDL·해당 gate 위반 0. | Alembic·DDL 감사·gate 결과 |
| TC-BEASYNC-004 | P0 | PY | db | <a id="tc-beasync-004"></a>승인된 mywebtemplate_test, DDL 없는 myweb_app | fixture DDL을 migrator로 분리하고 app role로 ready/signup/login/list/savepoint·rollback, mutation-approved PG pytest를 실행한다. | DDL 권한 없이 동작, PG 수집>0·skip 0·실패 0. | 권한·트랜잭션 readback·pytest 수치 |
| TC-BEASYNC-005 | P0 | PY | mixed | <a id="tc-beasync-005"></a>승인된 PostgreSQL 17 `mywebtemplate_test`(`0002_runtime_state_store`), backend 2 workers, 공유 Hop 벡터·격리 proxy | `alembic check` drift 0, 외부 예약 헤더(`X-MyWeb-*`) 비전달, 공유 벡터·프록시 신뢰 경계·`T_HOP_NONCE` 재사용 403, `T_RATE_LIMIT` IP/계정별 한도와 워커 간 공유(원시 IP 비저장 HMAC 태그), 격리 DB 풀 고갈/단절 중 `/readyz`·auth `503` fail-closed 및 복구를 비교한다. | 유효 벡터 100%, 무효/재사용 서명 403, 429 + Retry-After, DB 장애 503 fail-closed, 외부 예약값 전달/메모리 우회 0. | Alembic·격리 proxy·두 워커·DB 장애/복구 기록 |
| TC-BEASYNC-006 | P0 | PY | mixed | <a id="tc-beasync-006"></a>승인된 PostgreSQL 17 `mywebtemplate_test` | 비ASCII 가입/변경, v2 seed 계정의 실제 로그인으로 Argon2id·PyJWT를 확인하고 `T_REFRESH_GRACE` 공유 grace·refresh 동시 2요청 단일 회전·`P2-C` 25P02 해소·동시 멱등 요청 readback 및 `AuthService`/`Auth`/`AuthRouter` changed gate를 검사한다. | seed 로그인 성공, 단일 쓰기/회전, gate 0/0. | 해시 방식만·로그인 상태·쓰기 수·gate |
| TC-BEASYNC-007 | P0 | PY | api | <a id="tc-beasync-007"></a>config.test.ini + APP_ENV=prod, 합성 sample 행·승인된 테스트 DB | 격리 환경에서 sample 미등록과 명시적 ON의 GET/쓰기·BFF/직접 응답 및 DB 전후를 대조한다. | 기본 404, ON에도 adminEmail 등 실데이터·ensureBootstrap·쓰기 0. Backend 독립 방어 시험이며 Showcase는 모든 APP_ENV에서 이 API를 호출하지 않는다. | 상태·마스킹된 키·변경 건수 |
| TC-BEASYNC-008 | P0 | PY | mixed | <a id="tc-beasync-008"></a>Pydantic v2 DTO로 전환한 격리 API | Profile/Dashboard/Auth/Sample/Platform 요청·응답·responses, envelope/204, 422 input/ctx·비밀번호 마스킹, rememberMe strict bool, reset aliases·App JSON과 별도 command로 BE+DB --all을 검사한다. | 계약 보존, 422 코드 구분, BE+DB 전체 0/0/0. | API 마스킹 요약·pytest·command gate JSON |
| TC-BEASYNC-009 | P0 | PY/VT | command | <a id="tc-beasync-009"></a>수동 OpenAPI.py 제거 후 격리 FastAPI·PoC 소비자 | app.openapi()와 계약 JSON 비교, verify-generated·tsgo 및 기존 PoC loader에서 생성 Options 사용을 확인한다. | DTO/OpenAPI가 단일 정본, diff·타입 오류 0, 소비자 호환. | 스키마 diff·codegen·tsgo |
| TC-BEASYNC-010 | P0 | MANUAL/PY | command | <a id="tc-beasync-010"></a>별도 깨끗한 clone, 승인된 빈 테스트 PG 17 | Quickstart frozen install→Alembic→ready/login/list, FE 두 앱 build 및 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check), 단일 프로필 rule_gate --all --fail-on-warn(양쪽 파일 포함)·BE Py3.14/3.15 CI·PG skip 0, policy-only/qa-sync를 확인한다. V2-012의 git 추적 시크릿·의도치 않은 파일(파일명 감사; V2-013의 작업 트리 내용 검사와 별개)과 활성 체크아웃 re-pin 뒤 doc-sync/adapter를 검사한다. | 새 clone 재현, 0 tracked 실제 설정/비밀, 0/0 정책·QA·rule-gate 및 활성 snapshot 일치. | clone/CI 로그·파일명만 감사·freshness |
| TC-BFFSID-001 | P0 | PY | api | <a id="tc-bffsid-001"></a>테스트 공개 4101·내부 4102, PostgreSQL 17 `0003_bff_session_store` | 공개 ASGI/OpenAPI의 private 경로 비노출, 폐쇄 Web login/refresh/logout와 정상 App JSON 로그인→갱신→로그아웃, 내부 서명·IP+계정 rate-limit과 `T_BFF_SESSION` AEAD 저장 형태를 확인한다. | 공개 internal 404·스키마 제외, Web 410/AUTH_410_WEB_COOKIE_RETIRED, App 인증·폐기 정상, 내부 권한 검증·429 + Retry-After, AEAD 평문 0. | 포트·경로별 상태·헤더 속성·저장 형태 |
| TC-BFFSID-002 | P0 | PY | mixed | <a id="tc-bffsid-002"></a>승인된 PostgreSQL 17 `mywebtemplate_test`, 두 워커 | 원인별 새 활성 세션 A와 대조 계정 B로 single-flight/refresh 재사용·family 폐기, logout·실제 비밀번호 변경·reset을 각각 실행한다. DB 장애/복구 뒤 폐기·대조 세션, `0003_bff_session_store` alembic check와 기존 auth 이관 후 safe pytest를 확인한다. | 회전 1회, 폐기 대상만 복원 불가·B 유효, 503 + no-store, drift 0·테스트 실패 0. | API·폐기 전후·migration/pytest |
| TC-BFFSID-003 | P0 | VT/PW | mixed | <a id="tc-bffsid-003"></a>Core https://web.localhost:4443, 내부 4102/공개 4101 | 로그인·저장소/HTML/cache·서명 IP E2E·격리 세션 스토어(DB) 503·로그아웃 후 재진입을 확인한다. | 인증 쿠키만 보면 __Host-sid 한 개(Path=/; Secure; HttpOnly; SameSite=Lax; Domain 없음); 비인증 mw-theme는 별도. raw token 0, IP 한도 429·503 시 쿠키 보존/안전 오류, logout 재차단. | 쿠키 이름/속성·상태표·화면(값 비기록) |
| TC-BFFSID-004 | P0 | VT/PW | mixed | <a id="tc-bffsid-004"></a>Lean Core 입력 6종·UI 16종, 인증 4페이지+랜딩 | 모든 공개 컴포넌트 조작·바인딩·IME·키보드·overlay cleanup 및 Biome·ESLint·tsgo·Compiler·changed gate를 확인한다. | 행동 누락·예상 밖 경고·gate 오류 0, 상태/포커스 복구 정상. | 행동 원장·도구별 로그·콘솔 수 |
| TC-VAUTH-001 | P0 | VT/PW | mixed | <a id="tc-vauth-001"></a>격리 auth fixture·승인된 가입 | login/signup의 레이블, 빈 값/무효값·로그인 실패와 유일 계정 가입을 조작한다. | 접근 가능한 오류, 토큰 노출 0, 정상 가입 멱등. | URL·에러·마스킹 응답 |
| TC-VAUTH-002 | P0 | VT/PW | mixed | <a id="tc-vauth-002"></a>격리 reset fixture·테스트 시계 | forgot/reset에서 안내·유무 동일 응답, #token 우선/구 query fallback·scrub, 재사용/만료·기존 세션 거부를 확인한다. | 계정 열거/토큰 URL·history 잔존 0, 1회 완료·기존 세션 폐기. | 마스킹 상태표·URL 형태·피드백 |
| TC-VAUTH-003 | P0 | VT/PY | api | <a id="tc-vauth-003"></a>v2 BFF와 내부 4102 | cookie-only 직접 4101 요청, BFF authorize·short Bearer, 폐쇄 Web login/refresh/logout allowlist 제외를 확인한다. | 직접 API 보호, App JSON 유지, 브라우저 raw token 0. | 경계별 상태·헤더 이름 |
| TC-VAUTH-004 | P1 | PW | mixed | <a id="tc-vauth-004"></a>로그아웃·Stage 1부터 존재하는 보호 tasks | /dashboard/tasks 직접 및 비허용 return 목적지로 진입해 로그인/복귀 URL을 본다. | 보호 UI 미노출, 내부 안전 경로로만 복귀. | 요청/최종 URL·콘솔 수 |
| TC-VAUTH-005 | P0 | PW | mixed | <a id="tc-vauth-005"></a>게스트와 Core TLS 로그인 세션 | 두 세션으로 / 직접 진입·새로고침·소개/두 CTA와 href 확인. V2-009는 /login 이동과 기존 tasks 가드까지, V2-010부터 양쪽에서 대시보드 CTA를 눌러 최종 목적지도 확인한다. | 두 세션 모두 200·URL / 유지(자동 이동 0), V2-009는 두 href·/login·기존 보호 가드 확인, V2-010부터 회원 CTA→/dashboard·게스트 CTA→안전한 /login까지 실증. | 상태/URL·버튼명·두 세션 화면과 클릭 기록 |
| TC-VDASH-001 | P0 | PW | mixed | <a id="tc-vdash-001"></a>로그인 계정·격리 실패 fixture | /dashboard 요약·최근 행·tasks/settings 탐색, API 실패 시 안전한 code/requestId 표시를 확인한다. | 정상 요약과 실패 UI 구분, 민감 본문·콘솔 오류 0. | URL·상태별 화면 |
| TC-VDASH-002 | P0 | PW/PY | mixed | <a id="tc-vdash-002"></a>승인된 A/B 계정·여러 페이지 업무 fixture | A 생성→조회·수정→동일한 실재 ID에 B 조회/수정/삭제 거부→A 재조회 불변 확인→A 삭제 순서. 한글 IME 필터·페이지 번호를 실제 변경하고 새 탭/새로고침으로 복원한다. | 정상 CRUD와 검색/페이지 복원, 타 사용자 접근·변경 0. 이미 삭제한 ID의 404는 소유권 증거가 아니다. | ID 가명·A/B 전후 readback·URL 상태 |
| TC-VDASH-003 | P0 | PW | mixed | <a id="tc-vdash-003"></a>로그인 세션 + 안전한 프로필 저장 | ?tab=system 정규화·프로필 저장, login→dashboard/tasks/settings→logout→재진입을 확인한다. | system 탭 없음·profile 복원, sample 호출 0, 세션 재차단. | URL/네트워크 건수·logout 기록 |
| TC-VDASH-004 | P0 | PW/PY | mixed | <a id="tc-vdash-004"></a>승인된 독립 테스트 계정·변경 가능한 세션 | 비밀번호 오류/검증/포커스/중복 제출을 확인하고 격리 한도까지 시도해 429 및 Retry-After를 관찰한다. 별도 정상 계정으로 변경 후 password/auth version/reset token 원자성과 무관한 대조 계정 세션을 확인한다. | 실패 시 불변, 성공 시 이전 세션 전체 폐기·쿠키 정리·/login 복귀, 대조 계정 영향 0. | transaction·상태표·화면(원문 제외) |
| TC-SHOWCASE-001 | P0 | PW/VT | mixed | <a id="tc-showcase-001"></a>같은 브라우저의 Core TLS 로그인, 필수 로컬 Showcase ON + 별도 소비자 OFF 빌드 | Core 양성 보호 요청 후 랜딩의 VITE_SHOWCASE_URL 링크로 이동한다. 9개 데모·자산·worker·상호작용 등 Showcase가 개시한 요청 전체(목적지 무관) 및 응답 SID 건수와 Core 복귀 후 세션을 대조한다. URL을 비운 별도 소비자 OFF 빌드에서만 링크 없음·Core 데모 URL 404를 확인한다. | 필수 ON 익명 조작 정상·콘솔 0, SID 송수신 0. 운영 중지·운영 HTTPS 검증 생략 금지. | ON/OFF 빌드 구분·호스트/initiator별 건수·양성 대조 |
| TC-SHOWCASE-002 | P0 | VT/PW | mixed | <a id="tc-showcase-002"></a>Showcase 카탈로그, 확장 8종·rich 3종·로컬 PDF fixture | 각 공개 prop/이벤트·지원 상태와 키보드, 차트·편집기·PDF 로컬 worker·누락 오류 및 정리를 직접 조작한다. 외부 CSS·로컬 PDF worker로 style-src/worker-src 호환성과 CSP·HSTS(HTTPS)·frame-ancestors를 확인한다. | 모든 행동 원장 채움, SSR/CSR 오류·콘솔·CSP 위반 0. | 행동 원장·캡처·테스트 |
| TC-SHOWCASE-003 | P0 | VT/MANUAL | command | <a id="tc-showcase-003"></a>두 앱의 build:prod·workspace SBOM | 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. Core manifest에서 rich 의존 누출, SBOM의 허용 라이선스·구 PDF 패키지·외부 CDN worker 여부를 확인한다. | Core rich 0, @react-pdf-viewer/pdfjs-dist@3.x/CDN worker 0, 라이선스 확인. | 앱별 CSRF 등록/허용 함수 0개 원장·manifest·SBOM·라이선스 및 파일별 import 목록/Showcase 두 경로·fetch 호출 수 원장 |
| TC-SHOWCASE-004 | P0 | VT/PW | mixed | <a id="tc-showcase-004"></a>격리 4110, APP_ENV dev/test/prod 각각, static fixture·브라우저/SSR 계측 | 각 환경에서 백엔드 없이 9개 페이지 직접 SSR·hydrate, CRUD/form/admin/카탈로그 조작·새로고침 후 브라우저 요청과 SSR 프로세스의 upstream을 대조한다. | 모든 환경에서 fixture만 렌더·변경 초기화, SDK·Core BFF·API·내부 세션·실백엔드 PII/쓰기 0. CORS 차단 응답은 호출 0의 증거가 아니다. | 환경별 조작 전후 화면·호스트/메서드별 건수·서버 egress |
| TC-ROUTE-001 | P0 | VT/MANUAL | command | <a id="tc-route-001"></a>해당 단계에 존재하는 앱의 route manifest와 Unit code_paths | 두 인벤토리를 대조해 페이지별 index.tsx/-loader.ts/-view.tsx, 단일 Route export, 래퍼 props/훅 많은 뷰만 형제 route ID, 빈 섹션 생략 가능·최소 1개 마커의 정확한 한글 라벨/번호·오름차순/유일성·역방향 import 금지, Easy snapshot/ref/Obj·List 별칭을 소스/AST로 점검한다. | / 포함 누락·플랫 페이지·실수로 등록된 헬퍼·순환·잘못된 ID/라벨/명명 0; infra와 -helpers만 제외. V2-010까지 그 시점 Core 페이지만, V2-011부터 Core 8페이지·Showcase 9페이지(각 / 포함)의 분모/결과가 있어야 한다. | 앱별 URL→3경로·ID/라벨/명명 원장(036은 선언된 alias 이름 자동 검사, 실제 alias 존재/사용은 수동·AST 대조)·단일 프로필 양쪽 스캔 |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | <a id="tc-route-002"></a>해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |
| TC-THEME-001 | P0 | VT/PW | mixed | <a id="tc-theme-001"></a>V2-009/010은 Core TLS, V2-011부터 별도 Showcase도 포함, 서로 격리한 쿠키·OS light/dark | 자동(OS)·라이트·다크를 키보드로 고르고 이미 자동일 때도 자동을 다시 선택한다. 개별 호스트에서 명시 선택과 반대 OS 설정을 교차하고 navigation/reload/새 탭, JS 차단 첫 페인트 및 별도 JS 지연·허용 실행의 hydration 전후를 비교한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 미설정·무효 mw-theme·명시 light/dark와 반대 OS를 교차시키고 동시 SSR 두 세션 및 V2-011부터 두 호스트 격리를 확인한다. | 라이트·다크만 SSR `data-theme`과 `mw-theme`에 반영된다(`Path=/; SameSite=Lax; Max-Age=31536000`, HTTPS에서 `Secure`, host-only로 `Domain` 없음). 자동은 이미 선택된 상태에서도 속성을 제거하고 동일 플래그로 선호 쿠키를 만료시킨다(`Max-Age=0`); 자동은 저장하지 않는다. 쿠키 없음·무효에서 SSR 속성 없음, OS `prefers-color-scheme` 첫 페인트(미지원 기본 light), 자동 `aria-pressed="true"`. 명시 선택도 해당 버튼만 눌림. 두 로컬 origin의 선호·세션은 격리되고 HTML private/no-store; nonce 요청별 일치·unsafe-inline/FOUC/hydration 경고·다른 세션 오염 0. | 원본 HTML 속성·CSP/캐시·첫 프레임/완료 캡처·콘솔·선택/눌림 상태·쿠키 저장/만료 속성·테마 RPC 0건(쿠키 원문 미기록) |
| TC-RELEASE-001 | P0 | MANUAL | command | <a id="tc-release-001"></a>선행 12개 Check 영수증·보고, 격리 스택·python3·nginx·systemd-analyze, 작성된 deploy/ 작업 트리 및 그 입력에서 DEPLOY_QA_ROOT에 렌더한 테스트용 nginx.conf·4종 앱 units(스테이징 불필요) | 선행 12개 Check·보고와 격리 스택 liveness를 확인한다. command: web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check); doc_sync_check_pst.py, qa_case_sync_pst.py, 단일 프로필 rule_gate --all --fail-on-warn, validate_project_adapter.py(전체 completion 검사). `deploy/**`는 저장소 루트에서 `python3` 표준 라이브러리로 작업 트리 파일을 직접 전수 검사한다(숨김·ignored·미추적 포함; 스테이징 불필요). UTF-8 텍스트 템플릿 1개 이상, 누락·읽기 실패·링크·특수/바이너리 파일은 실패. 실제 비밀값 0건: JWT·개인키(PEM BEGIN … PRIVATE KEY)·비밀번호 리터럴·하드코딩 토큰·자격 내장 URL을 검사한다. env 예시의 모든 값과 그 밖의 자격 설정은 기본값 없는 단독 `${NAME}` 플레이스홀더만 허용한다. 정규식이 모르는 불투명 값까지 보장하지 않으므로 파일별 템플릿 검토에서 모든 자격 위치와 참조 이름, 나머지 리터럴의 공개 용도를 대조한다. 미분류 값·누락도 실패다. 이 입력에서 테스트 전용 경로·인증서로 격리된 DEPLOY_QA_ROOT의 nginx.conf와 4종 앱 서비스(패키지 unit/drop-in 포함)를 렌더한다. 기대 템플릿 목록↔실제 작업 트리↔렌더 파일·서비스 4종을 대조하고 `nginx -t`와 `systemd-analyze verify` 모두 종료 0이어야 한다. 증거는 경로·줄번호·규칙·건수·종료값만 남기며 원문 값은 출력하지 않는다. V2-012의 승인된 클린 클론 추적 감사를 대체하지 않으며 VCS 변경·운영 설정 설치/reload·서비스 기동·인증서 발급도 하지 않는다. | 모든 로컬 명령 통과·전수 검사 파일 수 > 0·비밀/미분류 값 0건·nginx/4종 유닛 구문 오류 0. 운영 접속/DB/배포 없이 Go smoke만 판정, 로컬 Prove 및 승인 컷오버는 별개 NOT_RUN에서 시작. | 앱별 quality/test/compiler 로그·문서/게이트/adapter 종료값·전체 작업 트리 파일별 경로·규칙·건수/플레이스홀더 검토·소스→렌더 매핑·선행 Check/liveness 근거 |
| TC-PROVE-001 | P0 | MANUAL | native_screen | <a id="tc-prove-001"></a>Stage 4 격리 Core TLS·Showcase 4110, main-owned DISPLAY=:0 Chrome | 게스트/회원 랜딩·두 CTA·테마 첫 페인트/토글/재방문, 인증·대시보드·IME·설정, 별도 호스트 전체 데모·Core SID 양성 대조를 실제 조작한다. | 사용자 흐름·두 테마·FOUC/콘솔 오류 0, Showcase SID 0; Playwright 대체 불가. | output/prove/<run>/screen/ URL·상태·캡처·마스킹 건수 |
| TC-PROVE-002 | P0 | PY/MANUAL | mixed | <a id="tc-prove-002"></a>4443 TLS, 4101/4102·PostgreSQL 17 `mywebtemplate_test` | API 행에서 secure SID/401·CSP/nonce/테마별 SSR 캐시, BFF/Origin/서명·2계정·회전/429/503/410·PROD docs/sample 금지를 확인한다. 별도 command 행에서 doc_sync_check_pst.py·qa_case_sync_pst.py·validate_project_adapter.py 및 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check), 단일 프로필 rule_gate --all --fail-on-warn의 Core 및 Showcase 파일 포함을 확인한다. | API 및 command 각각 PASS. DB 장애 회귀는 격리 풀 고갈/단절 주입에서만, 호스트 PG 클러스터 중단 금지. | output/prove/<run>/{api,command}/ 두 기록 |
| TC-PROVE-003 | P0 | PY | db | <a id="tc-prove-003"></a>승인된 빈 mywebtemplate_test PG17·migrator/app roles | upgrade head·alembic check, DDL 없는 app 권한, BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest. | drift 0·수집>0·skip 0·실패 0. SCREEN/API/CMD/DB 근거를 독립 reviewer가 모두 확인해야 운영 승인 요청 가능. | output/prove/<run>/db/ 권한·Alembic·pytest·별도 리뷰 |
| TC-PROVE-004 | P0 | MANUAL/PY | mixed | <a id="tc-prove-004"></a>TC-PROVE-001~003 모두 PASS + 독립 reviewer PASS + 사용자 명시적 컷오버 승인 | 메인이 최종 pg_dump(0600, pg_restore --list)와 v1 systemd/nginx를 백업하고 라이브 DB `PUBLIC Tc` 하드닝 + 클린 Alembic + 신규 Argon2id 데모 계정을 준비한다. 운영 장애 주입은 하지 않는다. 4종 앱 서비스(`4000/4001/4002/4010`) + 호스트 PostgreSQL 17·전용 nginx·별도 certbot lineage·catch-all 444·/dev 308을 확인한다. Showcase systemd에 BACKEND_ORIGIN 없음·서버/클라 빌드 백엔드 origin 매치 0·실제 SSR/브라우저 호출 0을 대조한다. 분리된 운영 QA 음성 대조는 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST 403·쓰기/업무 upstream 0이다. Core 로그인과 보호 요청 양성 대조→같은 브라우저에서 운영 Showcase→Core 복귀·로그아웃 순서로 점검한다. | 4000/4001/4002/4010 active·loopback(+PG 17), Core/API/Showcase HTTPS 정상, 정상 healthz/readyz·docs/redoc/openapi/public internal 404·폐쇄 Web login 410·무효 App login 401·Core 테마 동작. PROD SSR/클라 fixture-only·PII/쓰기/백엔드 호출 0·목적지 무관 Showcase 기원 요청 전체 SID 송수신 0. | output/prove/<run>/cutover/ 승인·백업 메타·ss·서비스·nginx -t·인증서 SAN/체인/갱신·native 화면·redacted browser/SSR egress 건수 |

### Step 2 통합 케이스: TC-RCTS-001 ~ TC-RCTS-009

`FE-WEB-START-004`의 AC-01~09에 1:1 대응하는 통합 케이스다. 각 행의 상세 절차와 증거는 [QA-FE-WEB-START-004](../qa/QA-FE-WEB-START-004.md)를 정본으로 하고, 여기서는 요약·추적에 필요한 최소 계약만 기록한다.

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-RCTS-001 | P0 | VT/MANUAL | command | <a id="tc-rcts-001"></a>`source ./env.sh`, HWI Python·rule-gate skill 설치, Node 26/pnpm | 3개 preset으로 `--preset tanstack-start-rule-preset --all`, `--preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all`, `--all`, `--changed`를 각각 `--fail-on-warn`으로 실행하고, 두 앱과 UI의 `biome check . --error-on-warnings`, `eslint src tests --max-warnings 0`, `tsgo --noEmit`, `doc_sync_check_pst.py`, `qa_case_sync_pst.py`, `validate_project_adapter.py`를 확인한다. 앱별 스캔 수와 FE checklist 39개 항목의 판정·경로:행 근거, review candidate별 처리 이유를 남긴다. RC-04 마커, RC-13의 캐시·URL·폼·UI 소유권, RC-14/15의 상태 격리를 대조한다. RC-29 예산 실측은 008 Prove에서 판정한다. | 네 실행 모두 exit 0(`error=0, warning=0, blocked=0`), 두 앱·UI quality/typecheck 및 doc/QA sync 오류·경고 0, 39개 검토 누락 0, 수동 적용 항목 충족, RC/TS 예외 0건. 기존 BE 예외는 변경하지 않는다. | 명령별 exit·`finding_counts`·manual 39·파일 수 JSON |
| TC-RCTS-002 | P0 | VT/PY | api | <a id="tc-rcts-002"></a>격리 API·승인된 A/B 계정 | POST 전환 7개·BFF 거절·bodyless delete·소유권·OpenAPI/SDK를 [대조](../qa/QA-FE-WEB-START-004.md#tc-rcts-002)한다. | 미등록 404, 메서드 405, 프레이밍 415에서 upstream 0회. 소유자 데이터 불변, 계약 차이 0. | operation·상태·건수·diff·readback |
| TC-RCTS-003 | P0 | PY/MANUAL | api | <a id="tc-rcts-003"></a>격리 API와 BFF | 언어 미지정·영어 지정 및 정상/비정상 오류를 [대조](../qa/QA-FE-WEB-START-004.md#tc-rcts-003)한다. | 한국어 기본값, 승인된 오류 필드만 표시, 비공개 진단 0건. | 상태별 투영 결과·요청 ID 대조 |
| TC-RCTS-004 | P0 | VT/PW | mixed | <a id="tc-rcts-004"></a>Core·지연 응답 | [API facade와 로그인](../qa/QA-FE-WEB-START-004.md#tc-rcts-004)에서 실패·취소·동시 요청·성공을 비교한다. | 공개 3개, 통신 알람 1회, 업무 오류 인라인 1회, 취소 알람 0회, 로딩·캐시 정리 정상. | 타입 검사·알람/요청 건수 |
| TC-RCTS-005 | P0 | VT/PW | mixed | <a id="tc-rcts-005"></a>A 프로필 2탭, 별도 B 프로필 | [동시 SSR과 A 로그아웃](../qa/QA-FE-WEB-START-004.md#tc-rcts-005)을 확인한다. | A 두 탭의 캐시·알림 초기화, 보호 화면 재진입 차단. B 유지, SSR 교차 0. | SSR·nonce 대조와 탭별 결과 |
| TC-RCTS-006 | P0 | VT/PW | mixed | <a id="tc-rcts-006"></a>Core·Showcase 폼 | [제출·포커스·한글 조합](../qa/QA-FE-WEB-START-004.md#tc-rcts-006)을 확인한다. | parse 결과 일치, 첫 유효 포커스 대상 선택, 중복·조기 제출 0. | 필드·제출 횟수·IME |
| TC-RCTS-007 | P0 | PW/VT | mixed | <a id="tc-rcts-007"></a>Showcase 4110 | [9개 경로·33개 섹션](../qa/QA-FE-WEB-START-004.md#tc-rcts-007)과 `#dataclass`를 조작한다. | dev/test/prod 모두 데모 외 통신·Valtio·콘솔 오류 0. | 라우트·섹션·통신 원장 |
| TC-RCTS-008 | P0 | VT/MANUAL | command | <a id="tc-rcts-008"></a>Core ON/OFF·Showcase | [산출물과 실측](../qa/QA-FE-WEB-START-004.md#tc-rcts-008)을 분리한다. | Go: RC-23 CSS·SSR 및 검사기 회귀 통과. Prove: axe 결과와 Lighthouse 접근성 ≥90·성능 ≥80, coverage ≥70%, Web Vitals·JS 기준 충족. | CSS·SSR 로그와 실측 보고서 |
| TC-RCTS-009 | P0 | VT/MANUAL | command | <a id="tc-rcts-009"></a>두 앱 build:prod, 체크아웃 밖 Core OFF 사본, 승인된 lock store | Core·Showcase에서 `compiler:check`를 실행해 정확한 Core 8뷰·Showcase 9뷰와 클라이언트 번들에 도달한 `packages/ui/src/{components,form}` 및 Showcase `src/components`, `controls`, `src/lib/form`의 CompileSuccess를 1:1 대조한다. Showcase를 물리 제외한 OFF 사본에서 `install --offline --frozen-lockfile` → `build:prod` → `compiler:check` → `pnpm list --prod --depth Infinity --json` SBOM을 만들고 `ssr ... --sbom ... --retired valtio`를 실행한다. | CompileError·bailout·빈 도달 집합 0, 8/9 뷰 집합 일치, reached form 어댑터 0 누락, OFF 오프라인 빌드 성공, SBOM·산출물에 `valtio` 및 Showcase/rich 자산 0, consumer OFF 데모 URL 404. | compiler JSON·OFF 빌드 로그·SBOM `--retired` 종료값·자산 검사 |

### 운영 컷오버 전용: TC-PROVE-004

`TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 일회성 migrator unit에만 마이그레이션용 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한해 Alembic·신규 Argon2id seed를 적용하고 종료한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).

Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다.

## Case Execution Rules

- `Steps` must be copied into the run report as executed steps or replaced with an equivalent command/browser trace.
- `Evidence` is mandatory for every `PASS` and `FAIL` row.
- `BLOCKED` requires a blocker reason and a next action; it is not a soft pass.
- Browser rows must capture the final URL, visible text anchors, and console error count. Screenshots are required for Prove and recommended for Go smoke.
- API rows must capture HTTP status, standard response envelope fields, and redacted body summary.
- UI component rows must exercise every public/documented behavior provided by each listed component. Render-only screenshots and representative-only family samples are insufficient.
- A component PASS requires: every documented example executed, every public prop/variant/state/event path either PASS/FAIL/BLOCKED/SKIPPED, visible state change when interactive, controlled/bound state assertion or equivalent DOM state, disabled/error/loading/readOnly variant when the component supports it, keyboard or focus behavior for interactive widgets, responsive behavior where the component exposes it, cleanup behavior for overlays/timers/listeners, and zero unexpected console errors.

## v1 보관 카탈로그 — 아래 경로·PASS·대상은 v2 실행 계약이 아니다

| Unit | AC 범위 | 보존 케이스 |
| --- | --- | --- |
| FE-WEB-PUBLIC-001 | AC-01~08 | TC-PUB-001~004, TC-TPL-001~006 |
| FE-WEB-AUTH-001 | AC-01~08 | TC-AUTH-001~004, TC-SESSION-001~004 |
| FE-WEB-AUTH-002 | AC-01~06 | TC-RESET-001~004 |
| FE-WEB-AUTH-003 | AC-01~06 | TC-PWCHANGE-001~004 |
| FE-WEB-DASHBOARD-001 | AC-01~04 | TC-DASH-001~004 |
| FE-WEB-PLATFORM-001 | AC-01~14 | TC-FEPLAT-001~004, TC-UICOMP-001~010 |
| BE-SAMPLE-001 | AC-01~03 | TC-BESAMPLE-001~003 |
| BE-AUTH-001 | AC-01~04 | TC-BEAUTH-001~004 |
| BE-AUTH-002 | AC-01~06 | TC-RESET-001~004 |
| BE-AUTH-003 | AC-01~06 | TC-PWCHANGE-001~004 |
| BE-DASHBOARD-001 | AC-01~04 | TC-BEDASH-001~004 |
| BE-PLATFORM-001 | AC-01~04 | TC-BEPLAT-001~004 |

## Template Surface Coverage

The default template surface is broader than a login/dashboard smoke. The following routes are mandatory unless a row is explicitly `SKIPPED` by current scope or `BLOCKED` by a concrete environment/fixture issue.

| Family | Required surfaces | Must prove |
| --- | --- | --- |
| Public/site | `/`, `/portfolio` | landing content, CTA/navigation, public-only access, no console/runtime error |
| Component catalog | `/component` | catalog loads, TOC/mobile TOC works, every exported/documented component and every provided behavior below is operated or dispositioned |
| Sample app | `/sample`, `/sample/dashboard`, `/sample/crud`, `/sample/form`, `/sample/admin`, `/sample/portfolio` | navigation, safe CRUD/form/admin interactions, empty/error states where supported |
| Auth/session | `/login`, `/signup`, `/forgot-password`, `/reset-password` plus cookie/session API path | render, validation, valid/invalid flows, one-time reset, session persistence/invalidation, no token leak |
| Protected app | `/dashboard`, `/dashboard/tasks`, `/dashboard/settings` | auth guard, page data, tabs/query state, profile/task surfaces |
| Backend/API | `/healthz`, `/readyz`, `/api/v1/auth/*`, `/api/v1/sample/*`, `/api/v1/dashboard*`, `/api/v1/profile/*` | standard envelope, auth boundary, CRUD/readback, validation/error envelope, masking |

## UI Component Inventory

The current component QA inventory is derived from three repo surfaces:

- exported template library: `frontend-web/app/lib/index.jsx`;
- component source files: `frontend-web/app/lib/component/**`;
- documentation/examples route: `frontend-web/app/component/**`.

All exported or documented UI components must be covered by `TC-UICOMP-*`. Source-only component files that are not exported and not documented must still be listed in the Prove report and dispositioned as `FAIL`, `BLOCKED`, or `SKIPPED` with an explicit reason. They must not disappear from the QA summary.

For each component, the QA runner must build a behavior ledger from its source signature, docs section, examples file, and current tests. A component is not PASS until every row in that component's behavior ledger is PASS or explicitly not executable with `BLOCKED`/`SKIPPED`.

| Inventory group | Components/items |
| --- | --- |
| Exported form controls | Input, Textarea, NumberInput, DateInput, TimeInput |
| Exported choice controls | Select, Combobox, Checkbox, CheckButton, RadioButton, Radiobox, Switch |
| Exported actions/overlays | Button, Dropdown, Modal, Confirm, Drawer, Toast, Tooltip |
| Exported display/feedback | Alert, Badge, Card, Stat, Skeleton, Empty, Loading, Icon |
| Exported data/rich widgets | EasyTable, Pagination, EasyChart, Tab, EasyEditor, PdfViewer |
| Exported data helpers | EasyObj, EasyList, useEasyEditor |
| Documented catalog aliases/sections | DataClass, Table, DateTime |
| Source-only component files requiring disposition | Slider |

## UI Component Behavior Ledger Contract

The Prove report must include a ledger with one row per component behavior, not one row per component family. Use this minimum shape:

| Ledger field | Required content |
| --- | --- |
| component | Component/helper name, such as `Button`, `EasyTable`, or `EasyObj` |
| inventory source | export/docs/example/source path that proves the behavior exists |
| behavior | prop, variant, event, state, binding mode, example, lifecycle, responsive, or accessibility behavior |
| execution type | `VT`, `PW`, `MANUAL`, or combined |
| steps | exact test/browser/manual operation used |
| expected | visible state, DOM/model state, callback, API/binding effect, or cleanup expected |
| status | PASS, FAIL, BLOCKED, or SKIPPED |
| evidence | screenshot/log/test name/DOM assertion/console count |
| blocker_or_exception | required for BLOCKED/SKIPPED |

Minimum behavior dimensions per applicable component:

| Dimension | Required check |
| --- | --- |
| import/render | component imports through `Lib` when exported, renders without SSR/CSR crash, and docs example mounts |
| examples | every item in the component's `*Examples.jsx` list is executed or dispositioned |
| public props | every prop exposed by source signature or docs is covered by at least one ledger row |
| variants | size/color/type/status/position/toolbar/layout/empty variants render correctly where supported |
| controlled/bound state | `value`/`checked`/`dataObj`/`dataKey`/EasyObj/EasyList modes stay synchronized where supported |
| events/callbacks | `onClick`, `onChange`, submit/confirm/close/page/sort/upload-like callbacks fire exactly once with expected payload where supported |
| disabled/readOnly/loading | disabled/readOnly/loading states block or alter behavior as intended |
| validation/error/success | invalid/error/success/helper states appear safely and do not leak internals |
| keyboard/focus/a11y | labels, aria attributes, Tab/Enter/Space/Escape, focus restore, and focus trap behavior are verified where applicable |
| overlay cleanup | Modal/Confirm/Drawer/Dropdown/Tooltip/Toast restore body scroll/focus/listeners/timers after close or unmount |
| data widgets | table pagination/sort/selection/empty/loading and chart tooltip/legend/responsive behavior are operated |
| rich/document widgets | editor content/mode/toolbar/readOnly/error/loading and PDF load/toolbar/file/error behavior are operated |
| responsive/mobile | mobile TOC and components with responsive layout are checked in narrow viewport |
| console/runtime | no unexpected console error, hydration error, or React controlled/uncontrolled warning |

## Public Funnel Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-PUB-001 | P0 | PW | Web target is reachable without auth. | Open `/`; wait for document ready; inspect hero/brand/primary CTA. | Public landing renders without redirect to login; no browser console error. | URL, title, visible text anchors, screenshot in Prove. | FAIL if route errors/redirects incorrectly; BLOCKED if browser route or web target is unavailable. |
| TC-PUB-002 | P0 | PW | TC-PUB-001 passed. | Click primary sample CTA or navigate to `/sample`; wait for route. | Sample hub route is reachable without auth and shows sample navigation/content. | Final URL, visible sample text, screenshot/log. | FAIL if auth is required or sample content missing; BLOCKED if browser route is unavailable. |
| TC-PUB-003 | P1 | PW | Sample hub reachable. | Open one concrete sample detail route such as `/sample/crud` or `/sample/admin`; verify initial data. | Detail route renders stable visible state and does not throw runtime/console errors. | URL, visible route heading/table/form anchor, console error count. | FAIL if detail route crashes; BLOCKED if no browser route or no safe sample route exists. |
| TC-PUB-004 | P1 | PW | Public routes reachable. | Inspect public header/footer navigation; verify login/protected-only items do not block public browsing. | Public navigation remains auth-free; protected links either absent or route through login safely. | DOM/text anchors and screenshot when Prove. | FAIL if public view requires auth; BLOCKED only for browser/tooling outage. |

## Template Route Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-TPL-001 | P0 | PW | Web target reachable without auth. | Open `/portfolio`; inspect route heading/content and public navigation back to template entry points. | Portfolio template route renders publicly, does not require auth, and has no console/runtime error. | URL, visible portfolio anchors, screenshot, console error count. | FAIL if route errors or requires auth; BLOCKED if browser/web target unavailable. |
| TC-TPL-002 | P0 | PW | Web target reachable. | Open `/component`; wait for the component catalog; use TOC to jump to at least DataClass, Button, Input, Modal, EasyTable, EasyEditor, PdfViewer sections. | Catalog renders all documented sections and TOC navigation scrolls without crashing. | URL, section anchors, screenshot/log, console error count. | FAIL if catalog/TOC/section render breaks; BLOCKED if browser route unavailable. |
| TC-TPL-003 | P0 | PW | Sample routes reachable. | Open `/sample`, `/sample/dashboard`, and `/sample/portfolio`; verify layout shell, cards/summary content, and route navigation. | Sample hub/dashboard/portfolio templates render stable public sample state. | URLs, visible headings/cards, screenshots. | FAIL if sample route crashes/misses core content; BLOCKED if browser unavailable. |
| TC-TPL-004 | P0 | PW | Safe sample CRUD fixture exists or sample route is read-only demo-safe. | Open `/sample/crud`; search/filter/page if available; create/edit/delete only in an approved isolated target. | CRUD template list and safe operations preserve visible state and do not mutate production data. | URL, action trace, before/after visible state, screenshot. | FAIL if approved safe CRUD breaks; BLOCKED if no safe write fixture. |
| TC-TPL-005 | P0 | PW | Sample form route reachable. | Open `/sample/form`; fill required fields, trigger validation, submit only to safe fixture/mock target. | Form validation, input binding, submit state, and error/success feedback match template behavior. | URL, input values/redacted payload shape, visible validation/success text, screenshot. | FAIL if validation/binding/submit state breaks; BLOCKED if no safe submit fixture. |
| TC-TPL-006 | P1 | PW | Sample admin route reachable and safe fixture is known. | Open `/sample/admin`; exercise tabs/filters/settings or safe admin action surface without destructive mutation. | Admin sample route renders its control surface and handles safe interactions without auth/session confusion. | URL, visible controls, action trace, screenshot. | FAIL if admin sample crashes or unsafe action leaks; BLOCKED if safe fixture unavailable. |

## Auth Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-AUTH-001 | P0 | PW | Web target reachable. | Open `/login`; inspect email/password fields, remember checkbox, forgot/signup links, submit button. | Login page renders with accessible controls and no auth redirect loop. | URL/title, control selectors/text anchors, screenshot. | FAIL if controls missing or page loops; BLOCKED if browser route/web target unavailable. |
| TC-AUTH-002 | P0 | PW | Demo/test auth fixture exists and backend auth is ready. | Fill demo/test credentials; submit login; wait for `/dashboard`; verify dashboard anchors. | Successful login redirects to dashboard and protected shell renders. | Final URL, visible dashboard anchors, screenshot, console error count. | FAIL if valid fixture cannot login while backend ready; BLOCKED if fixture/DB/auth store missing. |
| TC-AUTH-003 | P0 | PW | Login page reachable. | Submit invalid credentials that are safe test values. | User-safe error is shown; no token/cookie value appears in visible UI or console. | Error text anchor, console error count, redacted network/API summary if captured. | FAIL if token leaks or error missing; BLOCKED if login page/browser unavailable. |
| TC-AUTH-004 | P1 | PW | No authenticated browser session, or logout can be performed safely. | Open `/dashboard` directly while unauthenticated. | User is redirected to `/login` with safe return/next handling; no open redirect. | Requested URL, final URL, visible login text, redirect query summary. | FAIL if protected content renders unauthenticated or unsafe redirect appears; BLOCKED if session cannot be reset safely. |

## Auth Session Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-SESSION-001 | P0 | PW | Signup route reachable; safe unique signup fixture or mocked target exists. | Open `/signup`; inspect fields and terms/submit controls; submit empty/invalid values; submit a unique fixture only in approved safe target. | Signup UI validates required inputs, blocks unsafe invalid submit, and completes or reports duplicate/idempotent state safely. | URL, control anchors, validation text, redacted request summary or BLOCKED reason. | FAIL if validation/submit contract breaks; BLOCKED if safe write fixture is unavailable. |
| TC-SESSION-002 | P1 | PW | Forgot-password route reachable; email delivery is mocked or non-production-safe. | Open `/forgot-password`; submit invalid email, then safe test email if approved. | Page validates email format and shows safe reset-request feedback without exposing account existence or secrets. | URL, visible validation/feedback, redacted request summary. | FAIL if unsafe enumeration/leak or broken validation; BLOCKED if no safe email/reset fixture. |
| TC-SESSION-003 | P0 | PW/PY | Demo auth fixture and browser/API route available. | Login, reload dashboard, navigate to tasks/settings, then logout or clear session through approved path; revisit protected route. | Session persists across reload/navigation, then protected content becomes inaccessible after logout/session reset. | URL sequence, cookie presence summary without values, screenshots, console error count. | FAIL if stale protected content remains after logout; BLOCKED if no safe logout/session reset path. |
| TC-SESSION-004 | P0 | VT/PY | Repo env loaded and backend auth tests available. | Run session bootstrap/refresh/token-boundary tests across frontend BFF and backend auth. | Cookie-only direct API remains rejected; BFF forwards Bearer when appropriate; refresh/session bootstrap does not leak tokens. | Command, test file names, pass count, redacted response/cookie summary. | FAIL if token boundary breaks; BLOCKED if test toolchain unavailable. |

## Password Reset Completion Cases

Current RS-008 disposition is linked from `output/prove/20260713-password-reset-completion.md`: `TC-RESET-001~003` PASS, `TC-RESET-004` `SKIPPED_BY_USER_SCOPE_DECISION`; PASS 3 / SKIPPED 1 / BLOCKED 0 / FAIL 0 / NOT_RUN 0. On 2026-07-13 the user excluded real password-reset email send/receive from the active baseline because the product has no outbound mail infrastructure. This master keeps `TC-RESET-004` as the future provider-activation contract; the Prove report is the current execution evidence. Current deployed runtime cannot send password-reset email, so email-based self-service recovery is unavailable. The deployed `/forgot-password` success path must state `샘플 프로젝트에서는 실제 이메일을 전송하지 않습니다. 비밀번호 재설정 요청만 처리되었습니다.` in both an accessible inline status and an info toast; it must never claim a mail/link was sent.

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-RESET-001 | P0 | PY/PW | Isolated auth fixture and injected mail capture are available. | Request reset for one existing and one missing syntactically valid email; compare public responses; inspect captured source mail only for the existing fixture. | Both public responses are identical 200 `accepted`; existing fixture produces a fixed-origin `/reset-password#token=...` link; token raw value is absent from API response, DB token row, request target, and sanitized logs. | Redacted status/body comparison, mail-capture metadata without token, DB hash-shape assertion, nginx/log assertion. | FAIL if account existence/token leaks or response diverges; BLOCKED if no isolated mail/DB fixture. |
| TC-RESET-002 | P0 | PY/VT/PW | Controllable clock and mutation-safe fixture exist. | Open captured `/reset-password#token=...`; verify fragment scrub; separately verify legacy `/reset-password?token=...` fallback; test missing/short/mismatch; complete once; retry same token; test expiry, superseded token, and concurrent double-submit. | Fragment is consumed first and query/hash/history state are scrubbed; only one completion succeeds; used/expired/superseded token returns the same safe invalid-or-expired error; validation/focus/loading states are correct. | Focused pytest/Vitest, URL before/after summary without token, browser screenshot, concurrent result counts. | FAIL if token reuse/race succeeds or UI/log leaks it; BLOCKED if controllable clock/fixture/browser unavailable. |
| TC-RESET-003 | P0 | PY/PW | Fixture has pre-reset access/refresh plus known old password. | Reset password; call protected/refresh paths with old tokens; try old and new password login; inspect completion cookies and an unaffected second-user session. | Old access and refresh are rejected, old password fails, new password succeeds, completion clears auth cookies and does not auto-login, unaffected user remains valid. | Status matrix, cookie presence only, redacted login/session summaries, browser final URL. | FAIL if any old session/password remains valid or another user is invalidated; BLOCKED if isolated auth mutation is unavailable. |
| TC-RESET-004 | P0 | PY/MANUAL | Example config and injected sender tests are available; approved runtime provider credentials/from/public origin are required for real delivery. | Validate disabled/test sender, enabled production requirements, single public origin fragment-link construction, simulated failure, then request and receive one real external reset email through the configured provider. | Sender is injectable; production enablement fails closed without provider/from/public origin; no request Host or multi-origin allowlist builds the link; delivery failure keeps the generic public response; configured provider delivers the fragment link. | Config tests, fake sender calls, safe audit summary, and redacted real-delivery receipt metadata without token. | FAIL if misconfiguration silently enables reset, delivery enumerates users, or configured delivery fails; BLOCKED when approved provider config/credentials or external delivery proof is unavailable. |

## Authenticated Password Change Cases

`RS-009` Prove is linked from `output/prove/20260713-authenticated-password-change.md`: aggregate `TC-PWCHANGE-001~004` PASS 4 / FAIL 0 / BLOCKED 0 / NOT_RUN 0. The verdict combines Playwright functional browser slices for `TC-PWCHANGE-001~003`, PostgreSQL mutation/readback for `TC-PWCHANGE-002~003`, runner API status evidence, and focused Backend/Web/OpenAPI automation for `TC-PWCHANGE-004`; no single partial source is treated as full-case proof. The historical visual-control route remains recorded as `TOOL_BLOCKED_extension_backend_zero`, separated as a tooling/environment blocker because the user-approved isolated Playwright fallback and other required evidence produced a product verdict. Fallback screenshots are functional evidence only and do not claim visual/design fidelity. App remains deferred.

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-PWCHANGE-001 | P0 | VT/PW | Authenticated isolated fixture and settings password-change surface are available. | Open the password-change form; submit missing, shorter-than-eight, current-password-equal, and confirmation-mismatched new passwords; correct the values; inspect focus, loading, and rapid double-submit behavior without completing a production mutation. | Accessible field/summary errors move focus deterministically; minimum-eight, current-password-difference, and confirmation rules match Backend policy; loading disables duplicate submission and emits one request. | Focused Vitest, browser action trace, visible error/loading anchors, request count, screenshot/console count. | FAIL if validation/focus/loading diverges or duplicate requests escape; BLOCKED if no safe authenticated fixture/browser route. |
| TC-PWCHANGE-002 | P0 | PY/PW | Isolated user has a known current password, active sessions, and a pending reset token. | Submit a wrong current password; compare password login, auth version, access/refresh validity, cookies, and reset-token state before/after. | A safe auth error is returned; password, auth version, sessions, cookies, and reset-token rows are unchanged. | Focused pytest/API status, transaction/readback summary, cookie presence only, redacted browser error. | FAIL if any state mutates or sensitive detail leaks; BLOCKED if isolated mutation/readback fixture is unavailable. |
| TC-PWCHANGE-003 | P0 | PY/PW | Two isolated users exist; target user has old access/refresh, known old password, and a pending reset token. | Change the target password once; retry old password and old access/refresh; attempt the prior reset token; login with the new password; verify the second user's session. | Password update, auth-version increment, and reset-token supersession are atomic; success clears auth cookies and does not auto-login; old password/access/refresh/reset token fail, new login succeeds, and the unaffected user remains valid. | Transaction/readback matrix, redacted HTTP statuses, cookie presence only, browser final URL, second-user control result. | FAIL if mutation is partial, an old credential/token survives, auto-login occurs, or another user is invalidated; BLOCKED if isolated DB/browser mutation is not approved. |
| TC-PWCHANGE-004 | P0 | PY/VT | Backend test client and Web BFF/settings regression tests are available. | Exercise unauthenticated, hostile/missing Origin, non-JSON media, malformed payload, wrong-password, concurrent limit=1 reservation, threshold `429`, and success contracts; inspect OpenAPI/error envelope/requestId/masking and neighboring regressions. | Authentication, Origin, media, validation, atomic user+IP in-flight reservation, mismatch-only failure retention, standard/OpenAPI `429`, no-store/cookie cleanup, BFF boundary, and masking remain consistent; no password/token/cookie value is exposed. | Focused pytest/Vitest counts, threaded 1-accept/1-reject result, schema/envelope summary, Retry-After/no-store and cookie-presence summary. | FAIL if a boundary/rate-limit is bypassed, schema drifts, or secrets leak; BLOCKED if the scoped test toolchain is unavailable. |

## Dashboard Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-DASH-001 | P0 | PW | Auth fixture login succeeds. | Open `/dashboard`; wait for stats/list; inspect summary cards, chart region, quick links, recent table. | Dashboard shows summary content and no data fetch/runtime error. | URL, visible anchors, screenshot, console error count. | FAIL if dashboard errors with valid auth; BLOCKED if auth fixture/browser unavailable. |
| TC-DASH-002 | P0 | PW | Auth fixture login succeeds. | Open `/dashboard/tasks`; verify list, search/filter/sort or action surface; exercise one safe filter if available. | Task list route renders stable state and preserves query/filter behavior. | URL including query when used, visible list/action anchors, screenshot. | FAIL if route crashes or query state breaks; BLOCKED if auth/browser unavailable. |
| TC-DASH-003 | P1 | PW | Auth fixture login succeeds. | Open `/dashboard/settings`; verify profile/settings tabs and current user fields render. | Settings/profile surface renders without leaking secrets and without console errors. | URL, visible tab/profile anchors, screenshot, console error count. | FAIL if profile fetch/render fails with valid auth; BLOCKED if auth/browser unavailable. |
| TC-DASH-004 | P1 | PW | Safe API failure fixture or mocked target is available. | Force dashboard stats/list failure without destructive production mutation; open dashboard. | Error UI appears with safe request context such as code/requestId and no sensitive body. | Forced-failure method, UI text, requestId/code summary, screenshot. | FAIL if unsafe error or blank crash occurs; BLOCKED if no approved failure fixture exists. |

## Frontend Platform Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-FEPLAT-001 | P0 | VT | Repo env loaded. | Run middleware/proxy focused tests or full frontend test suite covering protected/private routes. | Unauthenticated protected page redirects; prefetch/session bootstrap behavior matches contract. | Command, test file names, pass count. | FAIL if assertion fails; BLOCKED if toolchain cannot run. |
| TC-FEPLAT-002 | P0 | VT | Repo env loaded. | Run BFF/session bootstrap/API runtime tests. | Cookie-to-Bearer forwarding, refresh handling, and standard API envelope are preserved. | Command, test file names, pass count. | FAIL if contract assertion fails; BLOCKED if toolchain unavailable. |
| TC-FEPLAT-003 | P1 | VT | Repo env loaded. | Run component/binding/model tests for shared components and hooks. | Controlled/bound state remains stable and no invalid React warnings are introduced. | Command, test file names, pass count. | FAIL if assertion/runtime warning appears; BLOCKED if toolchain unavailable. |
| TC-FEPLAT-004 | P1 | MANUAL | Dependency upgrade or baseline review is in scope. | Compare `package.json`, lockfile, framework decision doc, and build output warnings. | Major upgrades are isolated to approved dependency unit; warnings have profile exception or follow-up. | Version table, build warning summary, exception/follow-up IDs. | FAIL if unapproved major upgrade mixed into feature row; BLOCKED if package metadata unavailable. |

## UI Component Catalog Cases

These cases are mandatory for template Prove because `/component` is part of the default shipped product. Component rows may use Vitest for controlled/bound-state assertions, but each component's documented behavior also needs browser or manual evidence from `/component` unless the browser route is `BLOCKED`. The inventory above is the minimum target list; examples in this table are not a reduced subset.

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-UICOMP-001 | P0 | VT/PW | Repo env loaded; `/component` reachable. | Build behavior-ledger rows for Button, Input, NumberInput, Textarea, DateInput, and TimeInput from source/docs/examples; execute every documented example and every supported prop/state/event path. | Every form/action behavior updates visibly and controlled/bound values remain in sync; disabled/readOnly/error/loading variants behave as documented. | Behavior ledger rows, Vitest command/pass count, browser URL/section anchors, before/after DOM state, screenshot, console count. | FAIL if any provided behavior breaks or is omitted; BLOCKED if toolchain/browser or required fixture is unavailable. |
| TC-UICOMP-002 | P0 | VT/PW | Repo env loaded; `/component` reachable. | Build behavior-ledger rows for Select, Combobox, Checkbox, CheckButton, RadioButton, Radiobox, and Switch; execute every documented example and every supported prop/state/event path. | Choice controls toggle/select/filter exactly according to component contract; controlled/bound state, keyboard/focus, disabled/error variants, and callback payloads are verified. | Behavior ledger rows, test pass count, selected labels/values, keyboard trace, screenshot. | FAIL if any selected state/callback/key path diverges or is omitted; BLOCKED if component example cannot be reached. |
| TC-UICOMP-003 | P0 | VT/PW | Repo env loaded; `/component` reachable. | Build behavior-ledger rows for Dropdown, Modal, Confirm, Drawer, Toast, and Tooltip; execute every documented open/close/position/type/duration/focus/Escape/backdrop example. | Overlays open/close, focus/scroll lock is restored, destructive confirm requires explicit action, toasts/tooltips appear/disappear with expected timing/position/type, and cleanup succeeds. | Behavior ledger rows, test pass count, overlay open/close trace, focus/scroll/timer notes, screenshot, console count. | FAIL if any overlay state, cleanup, timing, or confirmation behavior breaks or is omitted; BLOCKED if browser unavailable. |
| TC-UICOMP-004 | P1 | PW | `/component` reachable. | Build behavior-ledger rows for Alert, Badge, Card, Stat, Skeleton, Empty, Loading, and Icon; execute every documented variant/status/icon/loading/empty example. | Display/feedback components render all documented variants consistently and empty/loading/success/error states are distinguishable from failures. | Behavior ledger rows, section anchors, variant labels, screenshot, console count. | FAIL if variants are missing, ambiguous, broken, or omitted; BLOCKED if catalog inaccessible. |
| TC-UICOMP-005 | P0 | PW | `/component` reachable; data examples loaded. | Build behavior-ledger rows for EasyTable/Table, Pagination, and EasyChart; execute every documented sort/page/select/empty/loading/chart-tooltip/legend/responsive behavior. | Data components preserve rows/page state, pagination bounds, selection, empty/loading state, chart tooltip/legend behavior, and responsive/accessibility behavior. | Behavior ledger rows, browser action trace, row/page labels, screenshot, console count. | FAIL if any data behavior breaks or is omitted; BLOCKED if example data cannot load due environment. |
| TC-UICOMP-006 | P1 | VT/PW | Repo env loaded; `/component` reachable. | Build behavior-ledger rows for EasyEditor, PdfViewer, Tab, and CodeBlock; execute every documented editor mode/toolbar/readOnly/error/loading/success, PDF toolbar/file/error, tab switch, and copy behavior. | Rich/document components switch mode/tab safely, preserve editor content, show PDF success or clear fixture-missing state, handle error/readOnly/loading variants, and do not crash SSR/CSR. | Behavior ledger rows, test pass count, editor/PDF/tab/code visible state, screenshot, fixture blocker if any. | FAIL if any rich/document behavior crashes, corrupts state, or is omitted; BLOCKED if PDF fixture/browser capability unavailable. |
| TC-UICOMP-007 | P0 | VT | Repo env loaded. | Run `bindingModels`, `datasetProxyInvariant`, `useModelValue`, `pageData`, and relevant component model tests. | EasyObj/EasyList/model binding does not produce stale reads, lost updates, invalid proxies, or React controlled/uncontrolled warnings. | Command, test files, pass count, warning capture. | FAIL if model invariant fails; BLOCKED if toolchain unavailable. |
| TC-UICOMP-008 | P0 | PW/MANUAL | Browser route available; `/component` reachable in desktop and narrow/mobile viewport. | Keyboard-tab through every interactive component family, open mobile TOC, close with Escape/backdrop, verify visible focus, aria labels, and no console/runtime errors. | Component catalog remains navigable by keyboard/mobile controls and all interactive widgets preserve focus/a11y affordances. | Viewport, URL, keyboard trace, focus anchors, screenshots, console count. | FAIL if keyboard trap/a11y label/focus restoration breaks or is omitted; BLOCKED if browser route unavailable. |
| TC-UICOMP-009 | P0 | MANUAL/VT | Repo source tree available. | Compare `frontend-web/app/lib/index.jsx`, `frontend-web/app/lib/component/**`, `frontend-web/app/component/docs/components/**`, and `frontend-web/app/component/docs/examples/**`; verify every exported or documented component appears in TC-UICOMP-001~008 evidence, and every source-only component is dispositioned. | No exported/documented component is omitted from QA; source-only items such as `Slider` are explicitly classified as intended internal/deferred/removed-or-to-document. | Inventory command output, coverage checklist, disposition for source-only items. | FAIL if exported/documented components are omitted; BLOCKED only if repo inventory cannot be read; SKIPPED only with explicit product decision. |
| TC-UICOMP-010 | P0 | MANUAL/VT/PW | TC-UICOMP-009 inventory is available. | For every component/helper in the inventory, produce the behavior ledger required above and reconcile it against source props, docs examples, tests, browser actions, and manual-only behaviors. | Every provided component behavior has a status and evidence; no public prop, documented example, state, event, binding mode, error/loading/disabled/readOnly variant, keyboard/a11y path, or cleanup behavior is silently omitted. | Behavior ledger artifact, reconciliation summary, missing-coverage list, final PASS/FAIL/BLOCKED/SKIPPED counts. | FAIL if any provided behavior lacks a disposition; BLOCKED only if source/docs inventory cannot be parsed or browser/tooling prevents execution. |

## Backend Sample Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BESAMPLE-001 | P0 | PY | Backend env and DB ready, or deployed API target reachable. | Run sample API pytest and/or call `/api/v1/sample/overview`. | HTTP 200 standard response with expected sample overview keys. | Test command or API status/body-key summary. | FAIL if 4xx/5xx with ready DB; BLOCKED if backend/DB unavailable. |
| TC-BESAMPLE-002 | P1 | PY | Query loader available. | Run SQL loader tests or resolve sample query keys used by overview/dashboard/tasks. | Required query keys resolve without unsafe string interpolation. | Test command, resolved query key list or pass count. | FAIL if key missing/unsafe query; BLOCKED if test DB/query dir unavailable. |
| TC-BESAMPLE-003 | P1 | PY | Backend test client or API target available. | Exercise invalid sample input or forced sample service error path. | Standard error envelope includes safe message/code/requestId when applicable. | HTTP status/body-key summary, redacted body. | FAIL if raw exception/leak; BLOCKED if no safe failure path. |

## Backend Auth Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEAUTH-001 | P0 | PY | Demo/test auth fixture and token secret configured. | Run auth pytest and/or call `POST /api/v1/auth/login` with fixture credentials. | 200 standard body; web login sets cookies or app login returns tokens only on app endpoint. | Test pass count or HTTP status plus redacted body/cookie presence. | FAIL if valid fixture rejected while DB ready; BLOCKED if fixture/secret/auth store missing. |
| TC-BEAUTH-002 | P0 | PY | Backend auth endpoint reachable. | Call login with invalid safe test password. | 401 standard error with safe code and no sensitive token body. | HTTP status/body-key summary. | FAIL if token issued or unsafe leak; BLOCKED if endpoint unavailable. |
| TC-BEAUTH-003 | P0 | PY | Test DB permits safe write or fixture setup is approved. | Run signup/idempotency tests or create a unique test user in isolated test DB. | User can be created or duplicate/idempotent behavior matches contract. | Test command/pass count or redacted API summary. | FAIL if contract breaks; BLOCKED if no safe write fixture. |
| TC-BEAUTH-004 | P1 | PY | Backend auth-protected endpoint reachable. | Call `/api/v1/auth/me` without Bearer token; optionally with cookie-only direct API as negative control. | 401 with `WWW-Authenticate` for direct protected backend API; cookie-only direct API is rejected unless BFF forwards Bearer. | HTTP status/body-key summary. | FAIL if unauthenticated direct API succeeds; BLOCKED if endpoint unavailable. |

## Backend Dashboard Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEDASH-001 | P0 | PY | Auth fixture and dashboard DB ready. | Run dashboard list pytest and/or call `GET /api/v1/dashboard?page=1&size=...` with Bearer token. | 200 standard response with list/meta keys and JSON-safe values. | Test pass count or HTTP status/body-key summary. | FAIL if 500/serialization error with ready fixture; BLOCKED if auth/DB fixture missing. |
| TC-BEDASH-002 | P0 | PY | Isolated test DB or approved safe write target. | Run dashboard create/update/delete pytest. | Create/update/delete round-trip matches owner scoping and readback. | Test pass count and affected test IDs. | FAIL if CRUD/readback contract fails; BLOCKED if writes are not safe/approved. |
| TC-BEDASH-003 | P1 | PY | Auth fixture available. | Run profile read/update pytest or call `/api/v1/profile/me` with Bearer token. | Profile read returns current user fields; safe update can be re-read. | Test pass count or HTTP status/body-key summary. | FAIL if profile read/update breaks; BLOCKED if auth/write fixture unavailable. |
| TC-BEDASH-004 | P1 | PY | Backend validation path available. | Send invalid dashboard payload in test client or isolated target. | 422 or mapped standard error; no raw stack trace or sensitive body. | HTTP status/body-key summary. | FAIL if invalid payload is accepted or leaks raw error; BLOCKED if no safe validation fixture. |

## Backend Platform Cases

| ID | Pri | Auto | Preconditions | Steps | Expected | Evidence | FAIL vs BLOCKED |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEPLAT-001 | P0 | PY | Backend target reachable. | Call `/healthz`. | 200 standard response with `ok: true`, version/start metadata. | HTTP status/body-key summary. | FAIL if backend running but health fails; BLOCKED if service unreachable. |
| TC-BEPLAT-002 | P0 | PY | Backend DB config present. | Call `/readyz`. | 200 with DB ready state, target list, latency; or concrete DB blocker. | HTTP status/body-key summary. | FAIL if DB ready config is broken; BLOCKED if DB unavailable outside product control. |
| TC-BEPLAT-003 | P1 | PY | Repo env loaded. | Run SQL binding/loader tests. | Unsafe interpolation is rejected or masked; SQL params remain bound. | Test command/pass count. | FAIL if unsafe SQL/log leak appears; BLOCKED if test DB/tooling unavailable. |
| TC-BEPLAT-004 | P1 | PY | Backend request logging available. | Run observability/requestId tests or call an API and inspect response/log summary. | requestId exists in response and access/log shape follows masking policy. | Test command/pass count or redacted requestId/log-key summary. | FAIL if requestId missing or secrets logged; BLOCKED if log access unavailable. |
