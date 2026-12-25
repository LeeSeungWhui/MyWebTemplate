# MyWebTemplate

MyWebTemplate v2는 웹 서비스의 로그인, 대시보드, 업무 목록과 UI 컴포넌트를 제공하는 스타터다.

| 경로 | 역할 |
| --- | --- |
| `frontend-web/apps/web` | Core: TanStack Start, Vite 8, React 19.3 + React Compiler, Tailwind v4, `useState`/`useImmer`/`Zustand`, TypeScript 7 |
| `frontend-web/apps/showcase` | 별도 호스트의 UI·CRUD 데모. 로컬 픽스처만 사용하며 Core 세션·API·DB와 연결하지 않음 |
| `backend` | `uv`, Python 3.15(3.14 호환), FastAPI async, SQLAlchemy 2.1 + `asyncpg`, Alembic, PostgreSQL 17 단일 스토어 |
| `frontend-app` | Expo SDK 58 앱. CI 품질·3플랫폼 번들 검사 대상, Android·iOS 실기기 QA는 미완료 |

Next.js v1은 `archive/v1-next` 태그로 보존한다. v2는 Next.js, SQLite 또는 Redis에 의존하지 않는다.

## 현재 FE 계약 (2026-12-16)

- 규칙 정본: `tanstack-start-rule-preset` = React Common Base v1.1(`RC-00`–`RC-29`) + TanStack Start Extension v1.0(`TS-01`–`TS-10`). 유효 40개 ID, checklist 39개. Legacy `tanstack-start-frontend-rule-preset`은 사용하지 않는다.
- HTTP: 공개 업무 operation은 `GET`/`POST`만. 갱신 `/{id}/update`, 삭제 bodyless `/{id}/delete`. 그 밖의 메서드는 BFF가 405로 거절한다.
- API: `Api.loadData`(loader) / `Api.useGet` / `Api.usePost` 3-method facade + 중앙 `{code,message}` 오류 알람 + BFF safe error projection.
- 폼·상태·스타일: `@myweb/ui/form` `useAppForm`(+Showcase `extendForm`), `useState`/`useImmer`/SSR 격리 `Zustand`, `rem` 전용(1–2px hairline 예외), 모든 컴포넌트 7섹션 마커.
- Web 폼은 화면 밖의 입력 모듈을 `validators.onSubmit`에 연결하고 저장할 때 같은 규칙으로 `parse(value)`한다. `useValidation`에 이미 판정한 오류와 안내 문구, 선택한 필드 ref를 화면 순서대로 전달한다. 첫 실패만 공용 `ValidationHost`의 단일 확인창으로 안내하고 확인·Escape 후 해당 입력으로 돌아간다. 같은 오류를 인라인이나 토스트로 다시 알리지 않는다. 서버 오류·네트워크 알림은 기존 경로를 유지한다.
- 검증: `biome check . --error-on-warnings`, `eslint --max-warnings 0`, `tsgo`, `vitest`, 3-preset rule gate, Core OFF SBOM `--retired valtio`.

## 보호 페이지와 업무를 직접 추가하기

1. **화면** — `frontend-web/apps/web/src/routes/_protected/dashboard/` 아래에 페이지 디렉터리를 만든다. `index.tsx`는 Route와 검색 조건, `-loader.ts`는 조회 준비, `-view.tsx`는 표시와 입력을 맡는다. TanStack이 관리하는 `routeTree.gen.ts`를 손으로 고치지 않는다.
2. **메뉴와 복귀** — `src/routes/_protected/route.tsx`의 메뉴와 `src/lib/reservedRoutes.ts`의 로그인 복귀 경로를 함께 검토한다. 기존 경로·메뉴와 중복하지 않는다.
3. **통신** — `src/features/<업무>/<업무>Operations.ts`에 방식·경로·공개 범위를 `Object.freeze({ method, path, access })`로 선언하고 파일 끝에서 이름으로 내보낸다. `access`는 로그인이 필요하면 `'user'`, 누구나 부를 수 있으면 `'public'`이다. 검색 조건은 `query: Object.freeze([...])`, 멱등 키는 `idempotent: true`, 본문 금지는 `bodyless: true`로 적는다. 같은 폴더에 입력 선택과 응답 판정 함수를 만들어 `src/api/index.ts`의 비공개 `OPERATION_POLICIES`에 한 행으로 등록한다. BFF 허용 경로는 이 상수에서 도출되므로 따로 고치지 않으며, 새 작업 파일을 만들었을 때만 `src/server/bffRoutes.server.ts`의 import와 `OPERATION_LIST`에 연결한다. `tests/artifact/bffBoundary.test.ts`의 고정 표에도 한 행을 더한다. 로더와 뷰는 상수를 직접 가져와 `Api.loadData`·`Api.useGet`·`Api.usePost`로만 호출한다. 조회 키는 `src/lib/api/queryKey.ts`로 만들고, 저장 뒤 캐시 변경은 업무 폴더의 `.ts` 모듈에 둔다. 화면은 `queryClient`를 직접 쓰지 않는다. 업무 번호(`{taskId}`)가 아닌 경로 변수를 쓰려면 `src/api/buildTarget.ts`, `src/api/index.ts`의 `SelectedRequest`, 고정 표 시험의 치환을 함께 넓힌다. 서버에서 미리 읽은 조회를 브라우저로 넘기려면 `src/router.tsx`의 `dehydrate`·`hydrate`에도 더한다.
4. **컴파일 확인** — 새 페이지 상대 경로를 `frontend-web/additional-pages.json`에 명시하고 `pnpm -C frontend-web --filter @myweb/web run compiler:check`로 목록과 실제 컴파일된 뷰의 누락·중복·추가 여부를 대조한다. 기본값은 Core 8개, Showcase 9개다.
5. **서버가 필요한 경우** — `backend/router/`에 Router를 추가하면 `backend/server.py`가 자동 등록하므로 수동 마운트가 필요 없다. `backend/service/`와 `backend/query/`의 SQL에서 소유자·검증·공개 키를 확인하고, 오류는 `backend/lib/ServiceError.py`와 ko/en 문구를 `backend/lib/I18n.py`에 함께 등록한다. 스키마가 바뀌면 `backend/db/metadata.py`와 `backend/alembic/versions/`의 리비전, `backend/tests/conftest.py`의 시험 정리 범위를 함께 맞춘다.
6. **회귀 확인** — 루트에서 `source ./env.sh` 후 `python3 -B scripts/cli/check_manual_api.py .`과 [검증 명령](docs/hwi-work-profile.md)을 실행한다. 공개 HTTP와 BFF, 로더·화면·SSR, 권한·오류·재시도 시험을 변경한 동작까지 확장한다. Showcase는 로컬 예제 전용이다.

## 처음 실행하기

일반 사용자로 Linux의 **새 사본**에서 시작한다. Git 메타데이터는 필요 없다. Bash, Python 3.11 이상, `uv`(백엔드 Python 3.15), Node **26.15.0 LTS**, pnpm **11.5.1**, PostgreSQL **17** 서버 도구와 `psql`, OpenSSL이 필요하다. 명령을 PATH에 두거나 PostgreSQL은 `/usr/lib/postgresql/17/bin`, Node는 `$HOME/.cache/node-v26.15.0-linux-x64/bin`에 설치한다. 기존 DB·사용자 INI·인증서는 복사하지 않는다.

```bash
./setup.sh
./dev.sh
```

설치는 두 잠금 파일을 준수하고 앱을 빌드한 뒤 전용 PG17에 스키마와 데모 계정을 만든다. `READY`가 뜨면 **별도 터미널**에서 아래처럼 로컬 인증서의 공개 키만 허용한 일회용 Chrome 프로필을 연다. 시스템 신뢰 저장소나 개인 Chrome 설정은 바꾸지 않는다.

```bash
google-chrome --user-data-dir="$PWD/.myweb-local/chrome" \
  --ignore-certificate-errors-spki-list="$(<.myweb-local/spki)" \
  https://web.localhost:4443/
```

회원 가입 후 로그인해 대시보드에서 업무를 추가하고 새로고침한다. 기존 데모 계정 `demo@demo.demo`는 개인 전용 `.myweb-local/demo-password`의 암호를 사용한다. 비밀 파일의 내용은 공유하지 않는다. Showcase는 `http://showcase.localhost:4110`에서 독립 실행된다. Core 4100·API 4101·내부 세션 4102는 루프백 전용이다. 로그인에는 4100이 아닌 **HTTPS 4443**을 사용한다.

- 종료: `./dev.sh` 터미널에서 Ctrl+C. 이 실행의 자식 프로세스만 종료하며 다음 `./dev.sh`에서도 데이터가 유지된다. 코드·공개 설정 변경 후에는 먼저 종료하고 `./setup.sh`로 다시 빌드·마이그레이션한다. 인증서가 갱신되므로 위 브라우저를 완전히 닫고 다시 연다.
- 설치 시 `.myweb-local/pgdata`와 `backend/config.test.ini`를 새로 만든다. 서버 식별자·사본 경로·5432가 아닌 할당 포트와 접속 설정이 일치해야 재사용한다. 기존 INI, 미확인 데이터, 점유 포트는 덮어쓰거나 해제하지 않는다. 점유 중인 본인 실행을 종료하거나 설정 없는 새 사본을 사용한다.
- 2026-12-25의 마이그레이션 통합 전에 설치하고 그 뒤 `./setup.sh`를 다시 실행하지 않은 사본은 `Can't locate revision` 오류로 멈춘다. DB는 바뀌지 않는다. 새 사본에서 설치한다.
- **통합 테스트 전용 사본에서만** `./setup.sh` 후 `./dev.sh --reset-and-pytest -W error::Warning`을 실행한다. 이 명령은 전용 DB의 회원·업무 데이터를 초기화한다. 특정 테스트 경로는 `backend` 기준으로 추가한다. PG만 필요한 경우 `./dev.sh --db-only`로 시작하고 Ctrl+C로 종료한다.
- 공개 제품명과 원격 Core·API·Showcase·폐쇄 개발 호스트는 [project.json](frontend-web/project.json)의 `name`과 `live`에서 한 번에 바꾼다. `local`은 별도 주소 쌍이다. 호스트는 서로 다른 소문자 DNS 이름, 운영은 포트·경로가 없는 HTTPS origin으로 지정한다. 주소가 변경되면 새 로컬 주소를 열고 [배포 안내](deploy/README.md)에 따라 환경을 렌더링한다.
- Core만 빌드할 때는 `VITE_SHOWCASE_URL=''`로 실행한다. 소비자 페이지는 `frontend-web/additional-pages.json`의 해당 앱 배열에 `src/routes` 기준 폴더명만 추가한다. 예: `_protected/dashboard/reports`. 각 폴더의 `index.tsx`, `-loader.ts`, `-view.tsx`와 라우트 트리·컴파일 성공 집합이 모두 일치해야 한다. [웹 CI](.github/workflows/frontend-web.yml)는 페이지마다 수정하지 않는다.

호스트 전용 HWI 검사는 [프로필](docs/hwi-work-profile.md)을 따른다. 호스팅 CI에서 스킬이 없을 때와 달리 `HWI_REQUIRE_HOST_HARNESS=1`에서는 도구 누락도 실패다. 코드 변경은 영향받는 `docs/spec` 페이지와 함께 갱신한다.
