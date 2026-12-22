# MyWebTemplate v2 배포 템플릿

이 디렉터리는 **설치용 완성 설정이 아닌 UTF-8 템플릿**이다. `${NAME}`을 승인된 배포 환경에서 단독 값으로 치환한다. 제품 env 예시는 `source`하지 않으며, 실제 env·INI·인증서·백업은 저장소 밖에 둔다. 아래 원장은 파일별로 자격 값의 위치 및 참조, 그리고 나머지 값의 공개 용도를 나눈다. 목록에 없거나 용도를 확인할 수 없는 값은 배포 전에 해결한다.

공개 설정은 `frontend-web/project.json` 한 곳에서 관리한다. `scripts/cli/render_deploy_qa.py`의 `project_values`가 표시명(`PROJECT_NAME`), `live.core/api/showcase/dev`의 DNS 이름(`WEB/API/SHOWCASE/DEV_HOST`)과 점을 이스케이프한 정규식(`*_SNI`)을 만든다. API 단독 배포에는 같은 공개 파일을 복사하고 `MYWEB_PROJECT_FILE`에 절대 경로를 지정한다. `PUBLIC_ORIGIN`은 `live.core`, 외부 API는 `live.api`, `SHOWCASE_ORIGIN`과 `VITE_SHOWCASE_URL`은 `live.showcase`다. 내부 연결 주소는 외부 도메인으로 바꾸지 않는다.

## 파일별 값 분류

env 예시의 키 이름은 전부 같은 이름의 `${NAME}`을 참조한다. KID는 비밀 키가 아니라 키 선택 식별자다. `ENV_FILE_*`와 `BACKEND_CONFIG`는 자격 값이 아닌 제한된 파일 위치다.

| 파일 | 자격 값 위치 / 참조 | 나머지 참조 및 공개 리터럴의 용도 |
| --- | --- | --- |
| `README.md` | 값 없음 | 구성·권한·운영 및 검증 절차 설명 |
| `env/web.env.example` | `MYWEB_INTERNAL_HOP_KEYS_JSON` | `NODE_ENV`, `APP_ENV` 실행 모드, `NITRO_HOST`, `NITRO_PORT` Core 리스너 참조(운영 unit에서 덮어씀), `PUBLIC_ORIGIN`, `BACKEND_ORIGIN`, `BFF_SESSION_STORE_ORIGIN`, `VITE_SHOWCASE_URL` 공개/loopback URL, `MYWEB_TRUST_LOOPBACK_PROXY` 신뢰 플래그, `MYWEB_INTERNAL_HOP_KID` 서명 식별자 |
| `env/api.env.example` | `MYWEB_STATE_TAG_SECRET`, `MYWEB_INTERNAL_HOP_KEYS_JSON`; `BACKEND_CONFIG`가 가리키는 외부 INI의 `[DATABASE]` 접속 자격 및 `[AUTH] secret_key` (재설정 메일 사용 시 `[PASSWORD_RESET] smtp_password`도 외부) | `BACKEND_CONFIG` API 전용 경로, `APP_ENV` 실행 모드, `LOG_DIR`, `LOG_LEVEL` 로깅, `MYWEB_ALLOW_NON_TEST_DB` 대상 가드, `MYWEB_TRUST_LOOPBACK_PROXY` 신뢰 플래그, `MYWEB_INTERNAL_HOP_KID` 서명 식별자 |
| `env/session.env.example` | `MYWEB_SESSION_AEAD_KEY`, `MYWEB_INTERNAL_HOP_KEYS_JSON`, `MYWEB_STATE_TAG_SECRET`; `BACKEND_CONFIG`가 가리키는 외부 INI의 `[DATABASE]` 접속 자격 및 `[AUTH] secret_key` | `BACKEND_CONFIG` 세션 전용 경로, `APP_ENV` 실행 모드, `LOG_DIR`, `LOG_LEVEL` 로깅, `MYWEB_ALLOW_NON_TEST_DB` 대상 가드, `MYWEB_SESSION_HOST`, `MYWEB_SESSION_PORT`, `MYWEB_SESSION_WORKERS` 리스너/워커, `MYWEB_SESSION_AEAD_KID`, `MYWEB_INTERNAL_HOP_KID` 키 식별자 |
| `env/showcase.env.example` | 없음 | `NODE_ENV`, `APP_ENV` 실행 모드, `NITRO_HOST`, `NITRO_PORT` Showcase 리스너 참조(운영 unit에서 덮어씀), `SHOWCASE_ORIGIN` 별도 공개 origin |
| `env/migrator.env.example` | `MYWEB_DEMO_PASSWORD`; `BACKEND_CONFIG`가 가리키는 외부 INI의 `[DATABASE_MIGRATOR]` DDL 자격 및 `[DATABASE]` seed DML 자격 | `BACKEND_CONFIG` 일회성 경로, `APP_ENV` 실행 모드, `MYWEB_ALLOW_NON_TEST_DB` 대상 가드, `LOG_DIR` 로깅, `MYWEB_DEMO_EMAIL`, `MYWEB_DEMO_NAME` 데모 식별 정보 (실제 값은 외부 관리) |
| `systemd/mywebtemplate-web.service` | `ENV_FILE_WEB`로 참조하는 외부 env | `CORE_DIR`, `NODE_BIN` 작업 위치/실행 파일, Nitro 산출물 상대 경로, `/usr/bin/env`의 주소·포트 고정(`127.0.0.1:4000`), cgroup loopback 제한, 서비스 설명·계정·의존성·재시작·샌드박스·설치 대상 |
| `systemd/mywebtemplate-api.service` | `ENV_FILE_API`로 참조하는 외부 env | `BACKEND_DIR`, `BACKEND_PYTHON`, `API_LOG_DIR` 작업·실행·기록 경로, `SEED_SCRIPT` 차단 대상, Uvicorn 진입점·고정 loopback·워커·프록시 정책, Python 플래그, 서비스 설명·계정·의존성·재시작·샌드박스·설치 대상 |
| `systemd/mywebtemplate-session.service` | `ENV_FILE_SESSION`으로 참조하는 외부 env | `BACKEND_DIR`, `BACKEND_PYTHON`, `SESSION_LOG_DIR` 작업·실행·기록 경로, `SEED_SCRIPT` 차단 대상, `MYWEB_SESSION_WORKERS` 실행 시 systemd 인자, 전용 모듈·고정 loopback·Python 플래그, 서비스 설명·계정·의존성·재시작·샌드박스·설치 대상 |
| `systemd/mywebtemplate-showcase.service` | 없음 | `ENV_FILE_SHOWCASE`, `SHOWCASE_DIR`, `NODE_BIN` 비자격 설정·작업 위치·실행 파일, Nitro 산출물 상대 경로, `/usr/bin/env`의 주소·포트 고정(`127.0.0.1:4010`), cgroup loopback 제한, 서비스 설명·계정·의존성·재시작·샌드박스·설치 대상 |
| `systemd/mywebtemplate-migrator.service` | `ENV_FILE_MIGRATOR`로 참조하는 외부 env (데모 암호는 argv에 넣지 않음) | `MIGRATOR_OS_USER`, `MIGRATOR_OS_GROUP` 격리 OS 계정, `BACKEND_DIR`, `BACKEND_PYTHON`, `SEED_SCRIPT`, `MIGRATOR_LOG_DIR` 작업·실행·기록 경로, `MYWEB_DEMO_EMAIL`, `MYWEB_DEMO_NAME` 실행 시 systemd 인자, Alembic/seed 명령·비테스트 대상 승인값·Python 플래그, 서비스 설명·의존성·샌드박스 |
| `nginx/00-default-catchall.conf` | `ssl_certificate_key` → `TLS_KEY_DEFAULT`; 공개 체인 `TLS_CERT_DEFAULT` | `TLS_OPTIONS_SNIPPET` 공통 TLS 옵션, IPv4/IPv6 기본 포트·이름·TLS 및 `444` 연결 종료 |
| `nginx/10-mywebtemplate-web.conf` | `ssl_certificate_key` → `TLS_KEY_WEB`; 공개 체인 `TLS_CERT_WEB` | `TLS_OPTIONS_SNIPPET`, `BLOCK_WEBSHELL_SNIPPET`, `DOT_MCP_LOCATIONS_SNIPPET` 호스트 스니펫, 공개 도메인·포트·SNI 불일치 `421`·업스트림·20m 제한·리다이렉트·헤더/Upgrade 정책 |
| `nginx/20-mywebtemplate-api.conf` | `ssl_certificate_key` → `TLS_KEY_API`; 공개 체인 `TLS_CERT_API` | `TLS_OPTIONS_SNIPPET`, `BLOCK_WEBSHELL_SNIPPET`, 공개 도메인·포트·SNI 불일치 `421`·업스트림·20m 제한·HTTP 리다이렉트·내부 경로 `404`·헤더 정책 |
| `nginx/30-mywebtemplate-showcase.conf` | `ssl_certificate_key` → `TLS_KEY_SHOWCASE`; 독립 공개 체인 `TLS_CERT_SHOWCASE` | `TLS_OPTIONS_SNIPPET`, `BLOCK_WEBSHELL_SNIPPET`, 별도 공개 도메인·포트·SNI 불일치 `444`·HTTPS 리다이렉트·Showcase 프록시와 전달 헤더 |
| `nginx/40-mywebtemplate-dev-closed.conf` | `ssl_certificate_key` → `TLS_KEY_DEV`; 공개 체인 `TLS_CERT_DEV` | `TLS_OPTIONS_SNIPPET`, dev 도메인·포트·TLS 및 `444` 연결 종료 (업스트림 없음) |

위 TLS 참조는 인증서 내용이 아니라 파일 경로다. nginx의 `$...`와 systemd 실행 인자의 `MYWEB_SESSION_WORKERS`, `MYWEB_DEMO_EMAIL`, `MYWEB_DEMO_NAME` 참조는 해당 런타임이 해석한다. 그 외 배포 위치 참조는 설치 전에 치환한다. 공통 TLS 옵션 스니펫은 검증된 호스트 정책을 연결하고, `BLOCK_WEBSHELL_SNIPPET`과 `DOT_MCP_LOCATIONS_SNIPPET`에는 기존 `block-webshell-patterns.conf`, `nginx-hwi-dot-mcp-locations.conf`를 각각 지정한다.

Core와 API가 동일 SAN 인증서를 공유하면 HTTP/2 클라이언트가 연결을 재사용할 수 있다. Core/API vhost에서 요청 대상과 연결의 TLS SNI가 다르면 업스트림에 전달하지 않고 `421 Misdirected Request`를 반환해, 클라이언트가 대상에 맞는 새 연결로 재시도할 수 있게 한다. 미등록 Host의 catch-all, 폐쇄 dev vhost 및 독립 인증서를 쓰는 Showcase의 SNI 불일치는 `444`로 연결을 종료한다.

## 운영 적용 체크리스트 (승인된 TC-PROVE-004에서만)

1. `TC-PROVE-001~003` PASS, 독립 Check PASS, 명시적 운영 컷오버 승인을 확인한다. 기존 v1 nginx/systemd를 백업하고, 운영 승인 절차에 따라 v1 앱을 중지해 DB 쓰기가 더는 없는 상태에서 최종 `pg_dump`를 받는다. 덤프는 권한 `0600`으로 분리 보관하고 `pg_restore --list`로 검증한 뒤에만 다음 단계로 간다.
2. **백업 검증 이후에만** 관리 세션이 PG 17의 `mywebtemplate`에 연결됐는지 `SELECT current_database(), current_user;`로 확인한다. 로그인 역할 `myweb_migrator`와 `myweb_app`은 미리 준비하되, app 역할은 migrator 역할·DB/스키마 소유권을 상속받지 않게 한다. 보존 스키마 이름(`public_v1_archive` 예시)이 사용 중이 아닌지 확인하고, 승인된 운영 세션에서 아래를 적용한다. v1 객체는 삭제하지 않으며, 새 `public`이 비어 있고 `myweb_migrator` 소유인지 확인한다.

   ```sql
   BEGIN;
   ALTER SCHEMA public RENAME TO public_v1_archive;
   REVOKE ALL ON SCHEMA public_v1_archive FROM PUBLIC;
   CREATE SCHEMA public AUTHORIZATION myweb_migrator;

   REVOKE CONNECT, TEMPORARY ON DATABASE mywebtemplate FROM PUBLIC;
   GRANT CONNECT ON DATABASE mywebtemplate TO myweb_migrator, myweb_app;
   REVOKE CREATE ON SCHEMA public FROM PUBLIC;
   GRANT USAGE ON SCHEMA public TO myweb_app;

   ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myweb_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
       GRANT USAGE, SELECT ON SEQUENCES TO myweb_app;
   COMMIT;

   SELECT has_schema_privilege('myweb_app', 'public', 'CREATE') AS app_can_create_public,
          has_schema_privilege('myweb_app', 'public_v1_archive', 'CREATE') AS app_can_create_archive,
          has_schema_privilege('myweb_app', 'public_v1_archive', 'USAGE') AS app_can_use_archive;
   ```

   `PUBLIC` 권한 회수만으로 기존 역할에 직접 부여된 권한이나 역할 상속으로 받은 권한은 없어지지 않는다. 운영 DB(`mywebtemplate`)와 `public_v1_archive` 소유권은 로그인 불가 전용 역할(`myweb_owner` 등 `NOLOGIN`)로 이전하고, 이전 v1 로그인 역할의 `mywebtemplate` 접속·스키마 권한을 모두 회수하며 `ALTER ROLE myweb_app IN DATABASE mywebtemplate SET search_path = public;`과 `myweb_migrator` `search_path = public`을 고정한다. 기존 ACL을 복구용으로 보존한 뒤 검증 쿼리를 다시 실행한다. `app_can_create_public`, `app_can_create_archive`, `app_can_use_archive` 세 값이 **모두 `false`**가 아니면 마이그레이션이나 서비스 기동으로 넘어가지 않는다.

   API·세션 INI에는 DDL 불가 `myweb_app`의 `[DATABASE]`만 두고 `[DATABASE_MIGRATOR]`와 그 자격은 제공하지 않는다. 두 env의 `MYWEB_ALLOW_NON_TEST_DB` 값은 승인된 운영 연결에서만 `1`로 둔다. `backend/lib/Config.py`의 가드는 non-`_test` **연결 허용** 여부를 검사하며, 이 값은 DDL 권한을 부여하지 않는다. 전역 env나 로컬 테스트에는 설정하지 않는다. 상시 API·세션 unit의 샌드박스에서 Alembic 디렉터리와 seed 진입점은 접근할 수 없다.
3. **다섯 unit(web, api, session, showcase, migrator) 모두 정확히 `APP_ENV=prod`**를 쓴다. `production`은 금지한다. Core는 정확히 `'prod'`일 때만 운영 환경 설정을 엄격하게 검증한다. 외부 `EnvironmentFile`은 쉘 스크립트가 아니다. `MYWEB_INTERNAL_HOP_KEYS_JSON` 같은 JSON은 값 전체를 **작은따옴표**로 감싼다(형태: `'{"키 식별자":"키 값"}'`). 이렇게 해야 바깥 따옴표만 제거되고 JSON 내부의 큰따옴표가 보존된다. 템플릿 치환 표기는 다음과 같으며, 생성된 파일과 실제 값은 저장소 밖에 둔다.

   ```ini
   MYWEB_INTERNAL_HOP_KEYS_JSON='${MYWEB_INTERNAL_HOP_KEYS_JSON}'
   ```

   INI는 필요한 서비스 계정(`User=myweb`, API·세션 전용)만 읽게 한다(`0640 root:myweb`). Core(`myweb-web`)와 Showcase(`myweb-showcase`)는 별도 OS 계정으로 분리하고 `InaccessiblePaths=-/etc/mywebtemplate -/data/workspace`로 DB·백엔드 INI 및 작업 트리 접근을 차단한다. 로그 디렉터리를 먼저 만들고 `ReadWritePaths`와 `LOG_DIR`를 일치시킨다.
4. Core LIVE 빌드에는 `VITE_SHOWCASE_URL`, Showcase LIVE 빌드에는 `APP_ENV=prod`와 `SHOWCASE_ORIGIN`을 준다. Showcase 런타임 origin은 빌드에 내장된 origin과 정확히 일치해야 한다. 다르면 기동이 실패한다. Showcase에는 별도 공개 origin 외에 Core나 백엔드·DB·세션 설정을 전달하지 않는다.

   `User=myweb`은 접근 권한 없는 비공개 사용자 홈(`0750`)을 통과하거나 소유자 전용 산출물(`0600`/`0700`)을 읽고 실행할 수 없다. Node, 잠금 파일로 구성한 Python `.venv`(인터프리터 링크 대상과 설치 모듈 포함), LIVE 빌드 산출물(서버 엔트리·청크·정적 파일)을 서비스가 읽을 수 있는 경로(예: `/opt/mywebtemplate-runtime/…`)에 스테이징한다. 공개 가능한 파일만 `umask 022`로 생성하거나 디렉터리·실행 파일 `0755`, 일반 파일 `0644`로 배치한다. 대안으로 systemd drop-in의 `BindReadOnlyPaths=`로 검증된 소스 경로를 서비스 네임스페이스의 읽기 전용 경로에 매핑한다. 바인드 마운트만으로 파일 모드가 바뀌지는 않으므로 대상 파일의 권한과 디렉터리 탐색 권한도 확인한다. 개인 홈이나 자격 파일에 공용 권한을 부여하지 않는다.

   운영용 Python 환경은 배포 사본의 `backend`에서 `uv sync --locked --no-dev`로 구성한다. 테스트용 SQLite 드라이버와 개발 도구는 설치하지 않는다. API·세션·마이그레이션에는 이 환경의 Python을 지정한다.

   `systemctl start` 전에 승인된 스테이징 경로를 변수에 지정해서 아래 검사를 수행한다. 읽기 전용 매핑을 사용하면 동일한 매핑을 적용한 사전 검증 네임스페이스에서 실행한다. migrator는 별도 계정에도 같은 실행·읽기 검사를 한다.

   ```bash
   sudo -u myweb-web test -x "$NODE_BIN" &&
   sudo -u myweb-web test -r "$CORE_DIR/dist/prod/nitro/server/index.mjs" &&
   sudo -u myweb-showcase test -x "$NODE_BIN" &&
   sudo -u myweb-showcase test -r "$SHOWCASE_DIR/dist/prod/nitro/server/index.mjs" &&
   sudo -u myweb test -x "$BACKEND_PYTHON" &&
   sudo -u myweb test -x "$BACKEND_DIR" &&
   sudo -u myweb test -r "$BACKEND_DIR/server.py" &&
   ! sudo -u myweb-web test -r /etc/mywebtemplate/api.ini &&
   ! sudo -u myweb-web test -r /etc/mywebtemplate/session.ini &&
   ! sudo -u myweb-showcase test -r /etc/mywebtemplate/api.ini &&
   ! sudo -u myweb-showcase test -r /etc/mywebtemplate/session.ini
   ```

   Core·Showcase unit의 `ExecStart`는 `NITRO_HOST`/`NITRO_PORT` env 예시가 비었거나 잘못돼도 각각 `127.0.0.1:4000`/`127.0.0.1:4010`을 덮어써서 고정한다. 두 unit은 `IPAddressDeny=any`와 `IPAddressAllow=localhost`로 cgroup의 IP 송수신도 loopback에 제한한다. API는 `4001`, 세션 전용 런처는 운영 모드에서 `4002`로 고정된다. 세션 env의 호스트/포트는 이 고정 계약을 나타내며 포트를 덮어쓰지 않는다.
5. 별도 OS 계정으로 `mywebtemplate-migrator.service`를 한 번만 실행한다. 그 전용 INI에 `[DATABASE_MIGRATOR]`의 `myweb_migrator` DDL 자격과 seed용 `[DATABASE]`의 `myweb_app` DML 자격을 분리한다. Alembic과 seed 접근은 해당 실행에만 허용한다. seed에는 명시적인 별도 데모 암호가 필요하며 내장 테스트 암호는 거부된다. 성공 후 migrator env·INI 접근을 회수하고 unit을 자동 시작 대상에 넣지 않는다.
6. A와 게시된 AAAA 레코드, ACME challenge 및 TLS 파일 권한을 확인한다. Showcase 인증서는 `showcase.hwiserver.duckdns.org` 전용 certbot lineage(기존 Core/API lineage에 확장 금지)를 사용한다. 세 제품 호스트의 SAN·체인·만료·갱신을 확인하고 별도 승인 없이 인증서를 먼저 발급하지 않는다. 유효한 TLS 이전에는 challenge 외 앱을 공개하지 않는다. 기존 사이트 및 default 선언과의 충돌을 제거한 뒤 `nginx -t`, `systemd-analyze verify` 통과 뒤에만 적용한다.
7. 운영 승인 후에만 적용·기동하고 네 앱의 loopback 바인딩을 확인한다. API health/ready, 공개 내부 경로 `404`, 외부 서명 헤더 제거, Core/API의 SNI 불일치 `421`, catch-all/dev 및 Showcase의 SNI 불일치 `444`, Core `/dev`와 `/dev/…`의 `308`, 독립 Showcase HTTPS·갱신 dry-run, Core 인증과 Showcase 격리를 [Prove 기준](../docs/spec/1-plan/qa-prove.html)의 운영 행대로 기록한다. 미승인이나 실패 시 공개를 멈춘다. 복구는 사전 DB/호스트 설정 백업과 보존된 v1 태그로만 한다.

Go 단계에서는 `scripts/cli/render_deploy_qa.py --out "$DEPLOY_QA_ROOT"`로 빈 격리 경로에만 렌더링하고, `nginx -t -p "$DEPLOY_QA_ROOT/" -c nginx.conf`와 `systemd-analyze verify "$DEPLOY_QA_ROOT"/units/*.service`만 수행한다. `nginx -t`의 임시 bind도 운영 주소를 건드리지 않도록 QA 렌더에서만 IPv4/IPv6 listen 주소·포트를 비특권 loopback으로 바꾸고 `ssl`, `http2`, `default_server` 옵션은 유지한다. 이 렌더링은 운영 설정 설치, 기동, 인증서 발급 또는 컷오버 증거가 아니다.
