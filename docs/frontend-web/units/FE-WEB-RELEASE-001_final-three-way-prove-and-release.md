---
id: FE-WEB-RELEASE-001
type: unit
domain: frontend-web
name: Final v2 Local 3-Way Prove & User-Approved Production Cutover
status: set
spec_status: set
build_status: implemented
verification_status: prove_pass
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-09
last_verified_at: 2026-12-09
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - docs/qa/**
  - docs/ops/**
  - deploy/**
  - scripts/cli/**
  - output/prove/**
  - frontend-web/packages/ui/src/components/Input.tsx
  - frontend-web/apps/web/tests/coreComponents.test.tsx
  - frontend-web/apps/showcase/tests/inputIme.test.tsx
entrypoints:
  - https://web.localhost:4443/
  - https://web.localhost:4443/login
  - https://web.localhost:4443/signup
  - https://web.localhost:4443/forgot-password
  - https://web.localhost:4443/reset-password
  - https://web.localhost:4443/dashboard
  - https://web.localhost:4443/dashboard/tasks
  - https://web.localhost:4443/dashboard/settings
  - http://showcase.localhost:4110/
  - http://showcase.localhost:4110/sample
  - http://showcase.localhost:4110/sample/dashboard
  - http://showcase.localhost:4110/sample/crud
  - http://showcase.localhost:4110/sample/form
  - http://showcase.localhost:4110/sample/admin
  - http://showcase.localhost:4110/sample/portfolio
  - http://showcase.localhost:4110/portfolio
  - http://showcase.localhost:4110/component
  - https://hwiserver.duckdns.org/ (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/login (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/signup (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/forgot-password (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/reset-password (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/dashboard (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/dashboard/tasks (TC-PROVE-004 only)
  - https://hwiserver.duckdns.org/dashboard/settings (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/ (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample/dashboard (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample/crud (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample/form (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample/admin (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/sample/portfolio (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/portfolio (TC-PROVE-004 only)
  - https://showcase.hwiserver.duckdns.org/component (TC-PROVE-004 only)
  - https://hwiserver-api.duckdns.org/healthz (TC-PROVE-004 approved cutover only)
  - 'https://hwiserver.duckdns.org/dev (TC-PROVE-004: 308; dev upstream not public)'
interfaces:
  - ALL /api/bff/$
  - GET /healthz
  - GET /readyz
  - POST /api/v1/auth/login -> 410
verification:
  - docs/qa/QA-FE-WEB-RELEASE-001.md
  - TC-PROVE-001, TC-PROVE-002, TC-PROVE-003, TC-PROVE-004, TC-RELEASE-001
links:
  - FE-WEB-RELEASE
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-RELEASE-001: Final v2 Local 3-Way Prove & User-Approved Production Cutover

## 1. 목적

로컬 격리 프로덕션 빌드(로컬 TLS `https://web.localhost:4443`, `127.0.0.1:4101/4102`, `showcase.localhost:4110`, PostgreSQL 17 `mywebtemplate_test` 단일 스토어; Redis/Valkey 미사용)에서 `native_screen`(hwiServer `DISPLAY=:0` Chrome Computer Use, 메인 직접 실행)·`api`·`db`·`command` Prove(`TC-PROVE-001~003`)를 통과한 뒤, 독립 `reviewer` 최종 검토 및 **사용자 명시적 컷오버 승인** 하에 live `mywebtemplate` DB 백업→클린 v2 초기화 및 4종 앱 서비스(`web:4000`, `api:4001`, `session:4002`, `showcase:4010`, + 호스트 PostgreSQL 17 `5432`) + nginx(`hwiserver.duckdns.org`, `hwiserver-api.duckdns.org`, `showcase.hwiserver.duckdns.org`) 전환 스모크(`TC-PROVE-004`)를 완료한다.

## 2. 사용자 시나리오 한 줄 요약

격리 3-way Prove와 독립 검토 뒤 승인받아 백업·클린 v2 DB·신규 데모 계정·4종 앱 서비스 전환을 진행한다. https://showcase.hwiserver.duckdns.org가 필수 공개 대상이다.

## 3. 현재 상태

Stage 1~4 전 Unit(13/13) 구현·독립 Check, 로컬 3-Way Prove(`TC-PROVE-001~003`) 및 사용자 명시 승인 라이브 운영 컷오버(`TC-PROVE-004`)가 모두 완료(`prove_pass`)된 상태다.

## 4. 목표 상태

`output/prove/<run>/{screen,api,db,command}/` (`TC-PROVE-001~003`) PASS + 독립 `reviewer` 최종 리뷰 PASS → 사용자 컷오버 승인 후 `output/prove/<run>/cutover/` (`TC-PROVE-004`) PASS.

## 5. 포함 범위

- `TC-PROVE-001` (`native_screen`, **메인 태스크 직접 실행**): 로컬 격리 스택(`127.0.0.1:4100` / `https://web.localhost:4443`, `showcase.localhost:4110`) 대상 hwiServer `DISPLAY=:0` Chrome + `hwiserver-computer-use` 실화면 조작·한글 IME·별도 호스트 Showcase 기원 요청·응답 __Host-sid 0건(mw-theme은 허용)·스크린샷·콘솔 0건 검증
- `TC-PROVE-002` (`api` + `command`): 메인 태스크가 loopback-only 로컬 TLS 프록시(`https://web.localhost:4443`, 자체서명 로컬 CA + QA Chrome 격리 프로필 신뢰)를 기동하고 `__Host-sid` `Secure` 속성, 보안 헤더·CSP nonce·SSRF/CSRF 차단·Hop Signature v1·2계정 소유권·회전 경합·`429`·`503`(DB 장애/풀 고갈 회귀는 격리 테스트 환경에서만 수행하며 호스트 PostgreSQL 서비스를 중단하지 않음)·`410` raw 쿠키 폐쇄·PROD 문서/sample 비공개 + `doc_sync`/`qa_sync`/`rule_gate --all`/`validate_project_adapter` 검증 (운영 도메인 비노출). Command 행: 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다.
- `TC-PROVE-003` (`db`): 빈 `mywebtemplate_test` `alembic upgrade head` + `alembic check` + `myweb_app` DDL 불가 role + `MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest` **수집 > 0, skip 0**
- 승인 후 최종 `pg_dump`(0600 + `pg_restore --list`)와 기존 systemd/nginx 설정 백업, live `mywebtemplate`의 `PUBLIC` `Tc` 하드닝(`REVOKE CONNECT, TEMPORARY ON DATABASE mywebtemplate FROM PUBLIC`)·migrator/app 역할·클린 Alembic·Argon2id 신규 데모 계정(구 PBKDF2 이관 없음), Core/API/session 전용 운영 설정(PostgreSQL 17 단일 스토어), nginx 외부 서명 헤더 제거. 실서비스 `GET /healthz`, `/readyz` 200, `/docs`·`/redoc`·`/openapi.json`·공개 `/internal/bff-session/*` 404, 폐쇄 Web 로그인 410·무효 App 로그인 401, Core TLS 로그인·테마·대시보드·로그아웃까지 점검한다.
- `TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 운영 DB 연결 서비스(API·세션, DDL 불가 `myweb_app`·Alembic/seed 경로 차단)와 일회성 migrator unit(`myweb_migrator`, Alembic·신규 Argon2id seed 후 종료)에만 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).
- Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다.
- 버전 관리할 deploy/** 템플릿: 4종 앱 systemd/서비스 구성(`4000/4001/4002/4010`), 비밀 없는 env 예시, 명시 vhost·catch-all nginx와 TLS/certbot 절차. 실제 운영 값·키·인증서·DB 사본은 추적하지 않는다. `deploy/**`는 저장소 루트에서 `python3` 표준 라이브러리로 작업 트리 파일을 직접 전수 검사한다(숨김·ignored·미추적 포함; 스테이징 불필요). UTF-8 텍스트 템플릿 1개 이상, 누락·읽기 실패·링크·특수/바이너리 파일은 실패. 실제 비밀값 0건: JWT·개인키(PEM BEGIN … PRIVATE KEY)·비밀번호 리터럴·하드코딩 토큰·자격 내장 URL을 검사한다. env 예시의 모든 값과 그 밖의 자격 설정은 기본값 없는 단독 `${NAME}` 플레이스홀더만 허용한다. 정규식이 모르는 불투명 값까지 보장하지 않으므로 파일별 템플릿 검토에서 모든 자격 위치와 참조 이름, 나머지 리터럴의 공개 용도를 대조한다. 미분류 값·누락도 실패다. 이 입력에서 테스트 전용 경로·인증서로 격리된 DEPLOY_QA_ROOT의 nginx.conf와 4종 앱 서비스(패키지 unit/drop-in 포함)를 렌더한다. 기대 템플릿 목록↔실제 작업 트리↔렌더 파일·서비스 4종을 대조하고 `nginx -t`와 `systemd-analyze verify` 모두 종료 0이어야 한다. 증거는 경로·줄번호·규칙·건수·종료값만 남기며 원문 값은 출력하지 않는다. V2-012의 승인된 클린 클론 추적 감사를 대체하지 않으며 VCS 변경·운영 설정 설치/reload·서비스 기동·인증서 발급도 하지 않는다.

## 6. 제외 범위

- Playwright로 `native_screen` Prove 대체 (금지; `DISPLAY=:0` 불가 시 environment NON-PASS로 보고)
- `coder` 워커에게 Computer Use 또는 프로덕션 서비스/DB 전환 위임 (전역 호스트 정책상 메인 태스크 전용)
- 실시간 v1 호환 롤백/다운그레이드 경로 유지 (컷오버 실패 시 사전 `pg_dump` 복원 + `archive/v1-next` 수동 복구만 가능)
- `frontend-app/**` 포팅

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `docs/qa/**`
- `docs/ops/**`
- `deploy/**`
- `scripts/cli/**`
- `output/prove/**`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-RELEASE-001.md`

## 10. 인터페이스

- `ALL /api/bff/$`
- `GET /healthz`
- `GET /readyz`
- `POST /api/v1/auth/login -> 410`

## 11. 데이터 / 상태 규칙

- Prove 증거에 비밀번호·세션 SID·JWT·쿠키 원문을 절대 기록하지 않는다.
- `TC-PROVE-001~003`은 반드시 승인 전 운영 도메인 노출 없이 로컬 격리 스택(`4100/4101/4102/4443`, PostgreSQL 17 `mywebtemplate_test`)에서만 실행한다.
- `TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 운영 DB 연결 서비스(API·세션, DDL 불가 `myweb_app`·Alembic/seed 경로 차단)와 일회성 migrator unit(`myweb_migrator`, Alembic·신규 Argon2id seed 후 종료)에만 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).
- Computer Use(`DISPLAY=:0`) 및 프로덕션 서비스 전환은 반드시 메인 태스크가 직접 소유·실행한다.

## 12. 완료 기준

- AC-01(`TC-PROVE-001`, `native_screen`): 로컬 native Chrome에서 게스트/로그인 `/`·두 CTA·두 테마·키보드·새로고침·보호 흐름·한글 IME·별도 호스트 9개 데모와 SID 0건을 확인한다. URL·첫 페인트·스크린샷·콘솔 0건을 기록한다. → TC-PROVE-001 ([시나리오](../../qa/QA-FE-WEB-RELEASE-001.md#ac-01))
- AC-02(`TC-PROVE-002`, `api`+`command`): 로컬 TLS(`https://web.localhost:4443`) 기준 `__Host-sid` `Secure` 속성, 보안 헤더·CSP nonce·SSRF/CSRF·Hop Signature v1·2계정 격리·회전 경합·`429`/`503`/`410`·PROD 비공개 및 command 행은 doc_sync_check_pst.py·qa_case_sync_pst.py·validate_project_adapter.py 및 다음 FE 게이트를 별도로 수행한다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. → TC-PROVE-002 ([시나리오](../../qa/QA-FE-WEB-RELEASE-001.md#ac-02))
- AC-03(`TC-PROVE-003`, `db`): 빈 `mywebtemplate_test` Alembic upgrade/check + DDL 불가 `myweb_app` + PG 테스트 수집 > 0, skip 0 및 독립 `reviewer` 최종 검증이 PASS한다. → TC-PROVE-003 ([시나리오](../../qa/QA-FE-WEB-RELEASE-001.md#ac-03))
- AC-04(`TC-PROVE-004`, 승인 후 운영): 검증된 최종 백업·클린 v2 DB 후 4종 앱 서비스(`4000/4001/4002/4010`) active/loopback(+ 호스트 PostgreSQL 17), 전용 nginx 및 certbot 발급·갱신·HTTPS, https://showcase.hwiserver.duckdns.org의 운영 fixture-only·브라우저/서버 백엔드 호출·Showcase 기원 SID 0건, 운영 same-site Origin → Core BFF POST 403, default_server 444·기존 /dev 308과 Core 보안 smoke를 확인한다. 미승인/인증서 실패는 공개·PASS 불가다. → TC-PROVE-004 ([시나리오](../../qa/QA-FE-WEB-RELEASE-001.md#ac-04))
- AC-05(`TC-RELEASE-001`, Go smoke 전용): 선행 12개 Check·보고와 격리 스택 liveness를 확인한다. command: web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check); doc_sync_check_pst.py, qa_case_sync_pst.py, 단일 프로필 rule_gate --all --fail-on-warn, validate_project_adapter.py(전체 completion 검사). `deploy/**`는 저장소 루트에서 `python3` 표준 라이브러리로 작업 트리 파일을 직접 전수 검사한다(숨김·ignored·미추적 포함; 스테이징 불필요). UTF-8 텍스트 템플릿 1개 이상, 누락·읽기 실패·링크·특수/바이너리 파일은 실패. 실제 비밀값 0건: JWT·개인키(PEM BEGIN … PRIVATE KEY)·비밀번호 리터럴·하드코딩 토큰·자격 내장 URL을 검사한다. env 예시의 모든 값과 그 밖의 자격 설정은 기본값 없는 단독 `${NAME}` 플레이스홀더만 허용한다. 정규식이 모르는 불투명 값까지 보장하지 않으므로 파일별 템플릿 검토에서 모든 자격 위치와 참조 이름, 나머지 리터럴의 공개 용도를 대조한다. 미분류 값·누락도 실패다. 이 입력에서 테스트 전용 경로·인증서로 격리된 DEPLOY_QA_ROOT의 nginx.conf와 4종 앱 서비스(패키지 unit/drop-in 포함)를 렌더한다. 기대 템플릿 목록↔실제 작업 트리↔렌더 파일·서비스 4종을 대조하고 `nginx -t`와 `systemd-analyze verify` 모두 종료 0이어야 한다. 증거는 경로·줄번호·규칙·건수·종료값만 남기며 원문 값은 출력하지 않는다. V2-012의 승인된 클린 클론 추적 감사를 대체하지 않으며 VCS 변경·운영 설정 설치/reload·서비스 기동·인증서 발급도 하지 않는다. 이때 운영 접근·DB 변경·인증서 발급 및 TC-PROVE-001~004 선실행은 없다. → TC-RELEASE-001 ([시나리오](../../qa/QA-FE-WEB-RELEASE-001.md#ac-05))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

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
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-RELEASE-001.md` (TC-PROVE-001, TC-PROVE-002, TC-PROVE-003, TC-PROVE-004, TC-RELEASE-001)
- Prove 기대: output/prove/<run>/{screen,api,db,command}/ (`TC-PROVE-001~003`) PASS + 최종 독립 리뷰 PASS + 사용자 승인 후 `output/prove/<run>/cutover/` (`TC-PROVE-004`) PASS.

## 14. 리뷰 중점

- Playwright 대체 없이 실제 `DISPLAY=:0` Chrome Computer Use 증거인지
- 로컬 TLS(`https://web.localhost:4443`)에서 승인 전 운영 노출 없이 `__Host-sid` `Secure` 속성이 검증되었는지
- DB 테스트가 `MYWEB_TEST_DB_MUTATION_APPROVED=1` 환경에서 skip 0으로 실행되었는지
- 최종 백업 무결성, 4종 앱 서비스(`4000/4001/4002/4010`) loopback/active(+ 호스트 PostgreSQL 17), nginx 설정·TLS SAN/갱신, PROD fixture-only egress·Core 활성 쿠키 양성 대조 및 Showcase SID 0건 확인

## 15. 예외 / 에러 / 엣지 케이스

- `DISPLAY=:0` 세션 비가용 시 즉시 `doctor` 진단 후 복구 불가하면 environment BLOCKED/NON-PASS로 정직 보고
- TLS/DNS/갱신·격리 또는 live smoke 실패 시 공개 중단·FAIL/BLOCKED와 이유를 기록한다. v2 Showcase vhost/서비스를 내리고 백업한 v1 systemd/nginx·DB 및 archive/v1-next로 수동 복구한다. 승인 없는 재시도·v1 공존은 없다.

## 16. 실행 계약

- 단계: Stage 4 (`V2-013`, queue order `13`)
- 소유 경계: **메인 태스크 직접 소유** (native_screen·live DB·4종 앱 서비스 및 nginx 컷오버·최종 판정); 로컬 Prove 뒤 독립 reviewer PASS와 별도 사용자 컷오버 승인 필수
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-release-001/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: 승인 후 클린 v2 초기화·신규 Argon2id 계정·앱 서비스와 전용 Showcase TLS 동시 오픈으로 확정했다.
- 2026-12-08: 사용자 결정으로 Redis/Valkey를 전면 제거하고 PostgreSQL 17 단일 스토어로 통합함에 따라 운영 컷오버 서비스 구성을 5종 → **4종 앱 서비스(`4000/4001/4002/4010`) + 호스트 PostgreSQL 17(`5432`)**로 확정했다.
- 2026-12-08: `BE-PLATFORM-003` Check R2 `P2-A` 사용자 결정 — 라이브 `mywebtemplate` DB의 `PUBLIC` `CONNECT/TEMPORARY`(`Tc`) 권한 하드닝(`REVOKE CONNECT, TEMPORARY ON DATABASE mywebtemplate FROM PUBLIC` + 실제 운영 역할 명시 `GRANT`)은 Stage 4 Cutover(`TC-PROVE-004`) 직전 운영 DB 전환 절차에 포함해 적용한다.
- 2026-12-09: 로컬 네이티브 X11 `ibus-hangul` Prove에서 확인한 한국어 IME 조합 중 `Enter` 조기 제출 결함을 수정하고, Linux `ibus-hangul`·Windows(`Process/229`) 및 macOS Chrome(`Enter/229`) 모두에서 조합 중 `Enter`로 발생한 `compositionend` 직후 `80ms` 이내 포워드 `Enter/13`만 1회 차단(`performance.now()` 기준, X11 `event.timeStamp` 역전 대응)하되 일반 `insertText`·스페이스 확정 뒤 `Enter`와 두 번째 `Enter`는 허용하도록 Core·Showcase 양 앱 `Input.tsx`를 동일 정책으로 통합했다. `deploy/README.md`의 운영 DB 전환 SQL에도 `public_v1_archive`의 `PUBLIC` 권한 회수와 `myweb_app`의 `public`/`public_v1_archive` 권한 3종 `false` 검증을 반영했다.
- 2026-12-09: 사용자 명시 승인 후 `TC-PROVE-004` 라이브 운영 컷오버를 완료했다. v1 설정·라이브 `mywebtemplate` 최종 `pg_dump`(`0600`, `pg_restore --list` 56항목) 백업 후 `public` → `public_v1_archive` 보존 분리, `NOLOGIN` 역할 `myweb_owner`로 DB·`public_v1_archive`·내부 28개 오브젝트 소유권 이전 및 구 `sunkus711` 권한·기본 권한 회수(`hwistock` DB 무간섭), `myweb_app`/`myweb_migrator` `search_path=public` 고정 및 권한 3종 `false` 확인. `/opt/mywebtemplate-runtime/` 독립 스테이징, 4종 운영 서비스 OS 계정 분리(`myweb-web`:4000·`myweb-showcase`:4010·`myweb`:4001/4002) 및 `InaccessiblePaths=-/etc/mywebtemplate -/data/workspace` 격리, 일회성 `mywebtemplate-migrator.service`(`myweb-migrator` 계정, `alembic upgrade head`/`check`·신규 Argon2id 데모 시드 후 자격 즉시 파기), nginx 5종 + 3개 전체 lineage `certbot renew --dry-run` 통과, OS 계정 분리 재기동 이후 라이브 HTTPS 41/41 PASS(SNI `421`/`444`, `/dev` `308`, same-site Showcase Origin → Core BFF POST `403`·쓰기 0, API `/docs`·`/internal/*`·`/sample/*` `404`, `/api/v1/auth/login` `410`), 네이티브 `DISPLAY=:0` Chrome 실시간 로그인→Showcase(CRUD·PDF 워커, `__Host-sid` 0·백엔드 호출 0)→Core 복귀→로그아웃 재차단 검증 및 사후 비밀 스캔 0건 완료(`output/prove/20261208-v2-local/cutover/`).

- 2026-12-12: `FE-WEB-START-004`부터 새 표준을 별도로 검증한다. V2-013의 Prove와 운영 반영 기록은 당시 기준으로 유지한다. 이후 배포에는 새 릴리스 행과 명시적 승인이 필요하다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-RELEASE-001.md`
