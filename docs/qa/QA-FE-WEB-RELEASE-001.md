---
schema_version: hwi.qa-scenario/v0
id: QA-FE-WEB-RELEASE-001
unit_id: FE-WEB-RELEASE-001
type: qa_scenario
domain: frontend-web
name: QA Scenario for FE-WEB-RELEASE-001
status: executed
owner: myweb-template
updated_at: 2026-12-09
links:
  - FE-WEB-RELEASE-001
  - FE-WEB-RELEASE
  - COMMON-INDEX
---

# QA Scenario: FE-WEB-RELEASE-001

- 2026-12-12 갱신: V2-013의 실행 기준과 `PASS`는 당시 기록으로 보존한다. [새 표준 검증](QA-FE-WEB-START-004.md)은 V2-014와 이후 별도 승인된 릴리스 행에만 적용한다.

- Unit: `docs/frontend-web/units/FE-WEB-RELEASE-001_final-three-way-prove-and-release.md` · Stage 4 / `V2-013`
- [QA master](../ops/qa-master-test-cases.md) · TC-PROVE-001, TC-PROVE-002, TC-PROVE-003, TC-PROVE-004, TC-RELEASE-001
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-05"></a>V2-013-AC-05-go-smoke-command | AC-05 | TC-RELEASE-001 | go-smoke | command | AC-05(`TC-RELEASE-001`, Go smoke 전용): 선행 12개 Check·보고와 격리 스택 liveness를 확인한다. command: web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check); doc_sync_check_pst.py, qa_case_sync_pst.py, 단일 프로필 rule_gate --all --fail-on-warn, validate_project_adapter.py(전체 completion 검사). `deploy/**`는 저장소 루트에서 `python3` 표준 라이브러리로 작업 트리 파일을 직접 전수 검사한다(숨김·ignored·미추적 포함; 스테이징 불필요). UTF-8 텍스트 템플릿 1개 이상, 누락·읽기 실패·링크·특수/바이너리 파일은 실패. 실제 비밀값 0건: JWT·개인키(PEM BEGIN … PRIVATE KEY)·비밀번호 리터럴·하드코딩 토큰·자격 내장 URL을 검사한다. env 예시의 모든 값과 그 밖의 자격 설정은 기본값 없는 단독 `${NAME}` 플레이스홀더만 허용한다. 정규식이 모르는 불투명 값까지 보장하지 않으므로 파일별 템플릿 검토에서 모든 자격 위치와 참조 이름, 나머지 리터럴의 공개 용도를 대조한다. 미분류 값·누락도 실패다. 이 입력에서 테스트 전용 경로·인증서로 격리된 DEPLOY_QA_ROOT의 nginx.conf와 4종 앱 서비스(패키지 unit/drop-in 포함)를 렌더한다. 기대 템플릿 목록↔실제 작업 트리↔렌더 파일·서비스 4종을 대조하고 `nginx -t`와 `systemd-analyze verify` 모두 종료 0이어야 한다. 증거는 경로·줄번호·규칙·건수·종료값만 남기며 원문 값은 출력하지 않는다. V2-012의 승인된 클린 클론 추적 감사를 대체하지 않으며 VCS 변경·운영 설정 설치/reload·서비스 기동·인증서 발급도 하지 않는다. 이때 운영 접근·DB 변경·인증서 발급 및 TC-PROVE-001~004 선실행은 없다. | PASS |
| <a id="ac-01"></a>V2-013-AC-01-full-run-native_screen | AC-01 | TC-PROVE-001 | full-run | native_screen | AC-01(`TC-PROVE-001`, `native_screen`): 로컬 native Chrome에서 게스트/로그인 `/`·두 CTA·두 테마·키보드·새로고침·보호 흐름·한글 IME·별도 호스트 9개 데모와 SID 0건을 확인한다. URL·첫 페인트·스크린샷·콘솔 0건을 기록한다. | PASS |
| <a id="ac-02"></a>V2-013-AC-02-full-run-api | AC-02 | TC-PROVE-002 | full-run | api | AC-02(`TC-PROVE-002`, `api`+`command`): 로컬 TLS(`https://web.localhost:4443`) 기준 `__Host-sid` `Secure` 속성, 보안 헤더·CSP nonce·SSRF/CSRF·Hop Signature v1·2계정 격리·회전 경합·`429`/`503`/`410`·PROD 비공개 및 command 행은 doc_sync_check_pst.py·qa_case_sync_pst.py·validate_project_adapter.py 및 다음 FE 게이트를 별도로 수행한다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. | PASS |
| V2-013-AC-02-full-run-command | AC-02 | TC-PROVE-002 | full-run | command | AC-02(`TC-PROVE-002`, `api`+`command`): 로컬 TLS(`https://web.localhost:4443`) 기준 `__Host-sid` `Secure` 속성, 보안 헤더·CSP nonce·SSRF/CSRF·Hop Signature v1·2계정 격리·회전 경합·`429`/`503`/`410`·PROD 비공개 및 command 행은 doc_sync_check_pst.py·qa_case_sync_pst.py·validate_project_adapter.py 및 다음 FE 게이트를 별도로 수행한다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. | PASS |
| <a id="ac-03"></a>V2-013-AC-03-full-run-db | AC-03 | TC-PROVE-003 | full-run | db | AC-03(`TC-PROVE-003`, `db`): 빈 `mywebtemplate_test` Alembic upgrade/check + DDL 불가 `myweb_app` + PG 테스트 수집 > 0, skip 0 및 독립 `reviewer` 최종 검증이 PASS한다. | PASS |
| <a id="ac-04"></a>V2-013-AC-04-full-run-mixed | AC-04 | TC-PROVE-004 | full-run | mixed | AC-04(`TC-PROVE-004`, 승인 후 운영): 검증된 최종 백업·클린 v2 DB 후 4종 앱 서비스(`4000/4001/4002/4010`) active/loopback(+ 호스트 PostgreSQL 17), 전용 nginx 및 certbot 발급·갱신·HTTPS, https://showcase.hwiserver.duckdns.org의 운영 fixture-only·브라우저/서버 백엔드 호출·Showcase 기원 SID 0건, 운영 same-site Origin → Core BFF POST 403, default_server 444·기존 /dev 308과 Core 보안 smoke를 확인한다. 미승인/인증서 실패는 공개·PASS 불가다. | PASS |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-PROVE-001 | P0 | MANUAL | native_screen | Stage 4 격리 Core TLS·Showcase 4110, main-owned DISPLAY=:0 Chrome | 게스트/회원 랜딩·두 CTA·테마 첫 페인트/토글/재방문, 인증·대시보드·IME·설정, 별도 호스트 전체 데모·Core SID 양성 대조를 실제 조작한다. | 사용자 흐름·두 테마·FOUC/콘솔 오류 0, Showcase SID 0; Playwright 대체 불가. | output/prove/<run>/screen/ URL·상태·캡처·마스킹 건수 |
| TC-PROVE-002 | P0 | PY/MANUAL | mixed | 4443 TLS, 4101/4102·PostgreSQL 17 `mywebtemplate_test` | API 행에서 secure SID/401·CSP/nonce/테마별 SSR 캐시, BFF/Origin/서명·2계정·회전/429/503/410·PROD docs/sample 금지를 확인한다. 별도 command 행에서 doc_sync_check_pst.py·qa_case_sync_pst.py·validate_project_adapter.py 및 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check), 단일 프로필 rule_gate --all --fail-on-warn의 Core 및 Showcase 파일 포함을 확인한다. | API 및 command 각각 PASS. DB 장애 회귀는 격리 풀 고갈/단절 주입에서만, 호스트 PG 클러스터 중단 금지. | output/prove/<run>/{api,command}/ 두 기록 |
| TC-PROVE-003 | P0 | PY | db | 승인된 빈 mywebtemplate_test PG17·migrator/app roles | upgrade head·alembic check, DDL 없는 app 권한, BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest. | drift 0·수집>0·skip 0·실패 0. SCREEN/API/CMD/DB 근거를 독립 reviewer가 모두 확인해야 운영 승인 요청 가능. | output/prove/<run>/db/ 권한·Alembic·pytest·별도 리뷰 |
| TC-PROVE-004 | P0 | MANUAL/PY | mixed | TC-PROVE-001~003 모두 PASS + 독립 reviewer PASS + 사용자 명시적 컷오버 승인 | 메인이 최종 pg_dump(0600, pg_restore --list)와 v1 systemd/nginx를 백업하고 라이브 DB `PUBLIC Tc` 하드닝 + 클린 Alembic + 신규 Argon2id 데모 계정을 준비한다. 운영 장애 주입은 하지 않는다. 4종 앱 서비스(`4000/4001/4002/4010`) + 호스트 PostgreSQL 17·전용 nginx·별도 certbot lineage·catch-all 444·/dev 308을 확인한다. Showcase systemd에 BACKEND_ORIGIN 없음·서버/클라 빌드 백엔드 origin 매치 0·실제 SSR/브라우저 호출 0을 대조한다. 분리된 운영 QA 음성 대조는 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST 403·쓰기/업무 upstream 0이다. Core 로그인과 보호 요청 양성 대조→같은 브라우저에서 운영 Showcase→Core 복귀·로그아웃 순서로 점검한다. | 4000/4001/4002/4010 active·loopback(+PG 17), Core/API/Showcase HTTPS 정상, 정상 healthz/readyz·docs/redoc/openapi/public internal 404·폐쇄 Web login 410·무효 App login 401·Core 테마 동작. PROD SSR/클라 fixture-only·PII/쓰기/백엔드 호출 0·목적지 무관 Showcase 기원 요청 전체 SID 송수신 0. | output/prove/<run>/cutover/ 승인·백업 메타·ss·서비스·nginx -t·인증서 SAN/체인/갱신·native 화면·redacted browser/SSR egress 건수 |
| TC-RELEASE-001 | P0 | MANUAL | command | 선행 12개 Check 영수증·보고, 격리 스택·python3·nginx·systemd-analyze, 작성된 deploy/ 작업 트리 및 그 입력에서 DEPLOY_QA_ROOT에 렌더한 테스트용 nginx.conf·4종 앱 units(스테이징 불필요) | 선행 12개 Check·보고와 격리 스택 liveness를 확인한다. command: web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check); doc_sync_check_pst.py, qa_case_sync_pst.py, 단일 프로필 rule_gate --all --fail-on-warn, validate_project_adapter.py(전체 completion 검사). `deploy/**`는 저장소 루트에서 `python3` 표준 라이브러리로 작업 트리 파일을 직접 전수 검사한다(숨김·ignored·미추적 포함; 스테이징 불필요). UTF-8 텍스트 템플릿 1개 이상, 누락·읽기 실패·링크·특수/바이너리 파일은 실패. 실제 비밀값 0건: JWT·개인키(PEM BEGIN … PRIVATE KEY)·비밀번호 리터럴·하드코딩 토큰·자격 내장 URL을 검사한다. env 예시의 모든 값과 그 밖의 자격 설정은 기본값 없는 단독 `${NAME}` 플레이스홀더만 허용한다. 정규식이 모르는 불투명 값까지 보장하지 않으므로 파일별 템플릿 검토에서 모든 자격 위치와 참조 이름, 나머지 리터럴의 공개 용도를 대조한다. 미분류 값·누락도 실패다. 이 입력에서 테스트 전용 경로·인증서로 격리된 DEPLOY_QA_ROOT의 nginx.conf와 4종 앱 서비스(패키지 unit/drop-in 포함)를 렌더한다. 기대 템플릿 목록↔실제 작업 트리↔렌더 파일·서비스 4종을 대조하고 `nginx -t`와 `systemd-analyze verify` 모두 종료 0이어야 한다. 증거는 경로·줄번호·규칙·건수·종료값만 남기며 원문 값은 출력하지 않는다. V2-012의 승인된 클린 클론 추적 감사를 대체하지 않으며 VCS 변경·운영 설정 설치/reload·서비스 기동·인증서 발급도 하지 않는다. | 모든 로컬 명령 통과·전수 검사 파일 수 > 0·비밀/미분류 값 0건·nginx/4종 유닛 구문 오류 0. 운영 접속/DB/배포 없이 Go smoke만 판정, 로컬 Prove 및 승인 컷오버는 별개 NOT_RUN에서 시작. | 앱별 quality/test/compiler 로그·문서/게이트/adapter 종료값·전체 작업 트리 파일별 경로·규칙·건수/플레이스홀더 검토·소스→렌더 매핑·선행 Check/liveness 근거 |

### 선행 12개 full-run 증거 인수

SCREEN=TC-PROVE-001, API/CMD=TC-PROVE-002, DB=TC-PROVE-003. 아래 각 행에서 최종 스택의 증거를 링크하고 담당자가 판정한다. Stage 1 어댑터/G1~G7은 당시 격리 빌드의 영수증 및 최종 v2 대응 회귀를 함께 확인한다(퇴역 API 재활성화 금지). Showcase 원장/SBOM, clean-clone 증거까지 필수이며 누락은 로컬 Prove 미완료다.

| 선행 시나리오의 full-run 행 | 로컬 증거 묶음 | 인수 기준 |
| --- | --- | --- |
| [QA-FE-WEB-START-001](QA-FE-WEB-START-001.md) / FE-WEB-START-001-PROVE-1 | CMD | Stage 3(`BE-PLATFORM-005`) 추적 편입 완료 후 클린 체크아웃에서 frozen install, TS 7/6 격리, SDK 재생성 diff 0, Start rule-gate 0/0/0 PASS. |
| [QA-FE-WEB-START-002](QA-FE-WEB-START-002.md) / FE-WEB-START-002-PROVE-1 | SCREEN/API/CMD | 프로덕션 빌드(`127.0.0.1:4100`) 기준 G1–G5 전 항목 자동 증거 및 콘솔/규칙 경고 0건. |
| [QA-FE-WEB-START-003](QA-FE-WEB-START-003.md) / FE-WEB-START-003-PROVE-1 | CMD | 채택 어댑터(`build:prod`) 프로덕션 서버에서 G1–G7 전체 재현 PASS. |
| [QA-BE-PLATFORM-002](QA-BE-PLATFORM-002.md) / BE-PLATFORM-002-PROVE-1 | API/CMD | Python 3.14/3.15 매트릭스 동기화, `APP_ENV=prod` 문서 비공개, test DB 가드, 담당 파일 룰게이트 0/0/0. |
| [QA-BE-PLATFORM-003](QA-BE-PLATFORM-003.md) / BE-PLATFORM-003-PROVE-1 | DB/CMD | 빈 `mywebtemplate_test` `alembic upgrade head` + `alembic check` + `myweb_app` DDL 불가 role + PG 통합 테스트 skip 0. |
| [QA-BE-AUTH-004](QA-BE-AUTH-004.md) / BE-AUTH-004-PROVE-1 | API/DB | 실제 PostgreSQL 17(`mywebtemplate_test`, `myweb_app` DDL 불가) 단일 스토어에서 `0002_runtime_state_store`·Hop Signature v1·2-worker rate-limit·`/readyz` DB fail-closed·멱등성·Argon2id·PyJWT·Sample PII 차단 PASS. |
| [QA-BE-PLATFORM-004](QA-BE-PLATFORM-004.md) / BE-PLATFORM-004-PROVE-1 | API/CMD | OpenAPI 계약 테스트 + 422 마스킹 + BE+DB rule-gate `--all` 0/0/0 + FE SDK 생성 diff 0 + FE tsgo PASS. |
| [QA-BE-AUTH-005](QA-BE-AUTH-005.md) / BE-AUTH-005-PROVE-1 | API/DB | 실제 PostgreSQL 17(`mywebtemplate_test`) 단일 스토어에서 4102 Hop Signature v1·`429`·2-worker 회전·재사용 family 폐기·전체 무효화·공개 raw 쿠키 `410`·DB `503` 장애/복구 PASS. |
| [QA-FE-WEB-AUTH-004](QA-FE-WEB-AUTH-004.md) / FE-WEB-AUTH-004-PROVE-1 | SCREEN/API | 로컬 TLS Core에서 실제 게스트·로그인 랜딩, 다섯 페이지, 라이트/다크 첫 페인트·재방문, Secure 세션·서명 IP·로그아웃 차단을 main-owned Computer Use/API로 확인한다. |
| [QA-FE-WEB-DASHBOARD-002](QA-FE-WEB-DASHBOARD-002.md) / FE-WEB-DASHBOARD-002-PROVE-1 | SCREEN/API/DB | 실제 프로덕션 빌드 + Computer Use로 대시보드·업무 CRUD·설정·비밀번호 변경·2계정 격리 PASS. |
| [QA-FE-WEB-PUBLIC-002](QA-FE-WEB-PUBLIC-002.md) / FE-WEB-PUBLIC-002-PROVE-1 | SCREEN/CMD | V2-011 ON부터 dev/test/prod에서 9개 데모·두 테마·SSR/브라우저 무백엔드·활성 Core 대조 SID 0건·8+3 행동 원장·CSP·SBOM 및 두 앱 전체 gate를 검증한다. 운영 호스트는 승인된 TC-PROVE-004만 사용한다. |
| [QA-BE-PLATFORM-005](QA-BE-PLATFORM-005.md) / BE-PLATFORM-005-PROVE-1 | CMD/DB | 새 클론 + 빈 `mywebtemplate_test` (PostgreSQL 17) + frozen install + 전 게이트 0/0/0 + 시크릿 추적 0건 재현 증거. |

### 운영 전환 순서 (로컬 smoke 아님)

`TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 운영 DB 연결 서비스(API·세션, DDL 불가 `myweb_app`·Alembic/seed 경로 차단)와 일회성 migrator unit(`myweb_migrator`, Alembic·신규 Argon2id seed 후 종료)에만 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).

Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다.

실패 시 추가 공개를 멈추고 사전 DB 및 v1 nginx/systemd 백업과 `archive/v1-next`로 수동 복구한다. 미승인은 BLOCKED이며 로컬 PASS를 운영 PASS로 이월하지 않는다.

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/showcase exec biome check . && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run && pnpm -C frontend-web --filter @myweb/showcase run compiler:check && python3 scripts/cli/doc_sync_check_pst.py . && python3 scripts/cli/qa_case_sync_pst.py . && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn && /home/hwi/.hwi/runtimes/hwi-skills/bin/python /home/hwi/.omp/agent/skills/hwi-work-harness/scripts/validate_project_adapter.py . --profile docs/hwi-work-profile.md --completion docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md && python3 - <<'DEPLOY_AUDIT' &&
from pathlib import Path
import re
import stat
import sys

root = Path("deploy")
ref = r'\$\{[A-Z][A-Z0-9_]*\}'
scalar = re.compile(ref + r'''["']?(?=\s*(?:$|[;,}\]])|\s+#|\s+["']?[A-Za-z_]\w*=)''')
env_field = re.compile(r'''\s*(?:export\s+)?[A-Za-z_]\w*\s*=\s*(["']?)''' + ref + r'''\1(?:\s+#.*)?\s*''')
sensitive = (r'pass(?:word|wd|phrase)?|pwd|secret(?:[_-]?key)?|token|authorization|credentials?|'
             r'(?:api|access|aead|signing|private|encryption)[_-]?key|keys[_-]?json|(?:database|redis|db)[_-]?url|dsn')
binding = re.compile(r'''(?<![\w.-])[\w.-]*(?:''' + sensitive + r''')["']?\s*[:=]\s*["']?(?:(?:Bearer|Basic)\s+)?''', re.I)
argument = re.compile(r'''(?:\b(?:Bearer|Basic|requirepass|masterauth)\s+|--(?:password|token|api-key|client-secret)\s+)["']?''', re.I)
markers = {
    "private-material": re.compile(r'\bBEGIN[ \t]+(?:[A-Z0-9-]+[ \t]+)*(?:PRIVATE[ \t]+KEY|CERTIFICATE)\b', re.I),
    "jwt": re.compile(r'\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*'),
    "token": re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[\w]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}|xox[baprs]-[\w-]+|sk[-_](?:live_|proj-)?[A-Za-z0-9_-]{16,})'),
    "inline-url-credentials": re.compile(r'''\b[a-zA-Z][\w+.-]*://[^\s/'"?#@]+@'''),
}

def audit(path):
    env = re.search(r'(?:^|\.)env(?:\.|$)', path.name, re.I)
    has_content = False
    with path.open(encoding="utf-8") as stream:
        for n, raw in enumerate(stream, 1):
            line = raw.rstrip("\r\n")
            if re.search(r'[\x00-\x08\x0b-\x1f\x7f]', line):
                return n, "non-text-template"
            if not line.strip():
                continue
            has_content = True
            for rule, pattern in markers.items():
                if pattern.search(line):
                    return n, rule
            if any(not scalar.match(line, m.end()) for p in (binding, argument) for m in p.finditer(line)):
                return n, "credential-not-placeholder"
            if env and not line.lstrip().startswith("#") and not env_field.fullmatch(line):
                return n, "env-not-placeholder"
    if not has_content:
        return 0, "empty-template"

# Enumerate the filesystem itself: dotfiles, ignored and newly authored files are all in scope.
files = findings = 0
pending = [root]
while pending:
    path = pending.pop()
    try:
        mode = path.lstat().st_mode
        if stat.S_ISDIR(mode):
            pending.extend(sorted(path.iterdir(), reverse=True))
            continue
        if path == root or not stat.S_ISREG(mode):
            issue = (0, "not-regular-template")  # never follow a symlink or open a device/FIFO
        else:
            files += 1
            issue = audit(path)
    except (OSError, UnicodeError):
        issue = (0, "unreadable-or-non-utf8")
    if issue:
        findings += 1
        print(f"{str(path)!a}:{issue[0]} {issue[1]}", file=sys.stderr)  # no matched text
    else:
        print(f"checked {str(path)!a}")
if not files and not findings:
    findings += 1
    print("deploy: no templates", file=sys.stderr)
print(f"deploy templates: files={files}, findings={findings}")
sys.exit(0 if files and not findings else 1)
DEPLOY_AUDIT
nginx -t -p "${DEPLOY_QA_ROOT:?}/" -c nginx.conf &&
    systemd-analyze verify "$DEPLOY_QA_ROOT"/units/*.service
```

- Go 증거: `output/go-check/fe-web-release-001/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
