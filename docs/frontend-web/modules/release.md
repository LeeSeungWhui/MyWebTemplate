---
id: FE-WEB-RELEASE
type: module
domain: frontend-web
name: Web+Backend v2 Final Prove & Release Gate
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
  - /healthz
  - /readyz
interfaces:
  - ALL /api/bff/$
  - GET /healthz
  - GET /readyz
verification:
  - docs/qa/QA-FE-WEB-RELEASE-001.md
  - TC-PROVE-001
  - TC-PROVE-002
  - TC-PROVE-003
  - TC-PROVE-004
  - TC-RELEASE-001
links:
  - FE-WEB-RELEASE-001
---

# Web+Backend v2 Final Prove & Release Gate

Owns local native_screen/API/DB + command Prove and separate live cutover after verified backup and fresh Argon2id demo seed. `TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 운영 DB 연결 서비스(API·세션, DDL 불가 `myweb_app`·Alembic/seed 경로 차단)와 일회성 migrator unit(`myweb_migrator`, Alembic·신규 Argon2id seed 후 종료)에만 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지). Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·Redis·세션 키를 주입하지 않는다.

V2-013의 실행 결과는 당시 기준으로 유지한다. 다음 2026-12-12 Prove 기준은 V2-014와 이후 별도 승인된 릴리스에만 적용한다: 3-preset rule gate(`tanstack-start-rule-preset` + FastAPI + DB naming) 0/0/0, `biome check . --error-on-warnings`, Compiler Core 8뷰·Showcase 9뷰 + 도달 UI/form 어댑터, `rem` CSS 판정, Core OFF `--retired valtio` SBOM, 접근성 ≥90·coverage ≥70%·LCP <2.5s·INP <200ms·CLS <0.1·Lighthouse ≥80·route JS gzip ≤200000 bytes를 실제 측정한다.

Included units:

- `FE-WEB-RELEASE-001`: Final local 3-way Prove (`TC-PROVE-001~003`) and user-approved production cutover (`TC-PROVE-004`).
