# 모바일 업무 공간

Node 26.15.0과 pnpm 11.5.1을 사용합니다. 저장소 루트에서 `source ./env.sh` 후 `cd frontend-app`으로 이동합니다.

```sh
pnpm install --frozen-lockfile
pnpm start
```

- Android는 `pnpm android`, macOS의 iOS 시뮬레이터는 `pnpm ios`로 시작합니다. Expo SDK 58을 지원하는 실행 환경과 개발 장치가 필요합니다. 기기 등록·서명·스토어 배포는 포함하지 않습니다.
- 웹 보조 확인은 `pnpm web` 실행 후 **http://127.0.0.1:4100**에서 진행합니다. `localhost`나 다른 포트는 허용된 출처와 다릅니다. 정적 내보내기도 같은 주소에서 제공해야 합니다.
- 이름과 API·Core 주소는 빌드 시 `../frontend-web/project.json`을 읽습니다. 기본 `local`은 공개 API `http://127.0.0.1:4101`, 웹 보안 설정·재설정 메일 링크는 `https://web.localhost:4443`입니다. 공개 API의 `/readyz`가 준비 상태이고 해당 Core의 TLS와 별도 웹 로그인이 동작하는지 확인하세요. 앱이 서버나 데이터베이스를 시작하지 않습니다.
- 실제 단말의 `127.0.0.1`은 개발 PC가 아닙니다. Android USB 개발 환경에서는 승인된 시험 서버에 한해 `adb reverse tcp:4101 tcp:4101`로 API를 연결할 수 있습니다. Android 빌드의 평문 제한, iOS 네트워크 정책, 로컬 TLS 신뢰 상태를 별도로 확인하세요. 기기에서 두 주소에 모두 접근할 수 없다면 프로젝트 설정에 기기에서 신뢰할 수 있는 시험용 HTTPS 주소 쌍을 지정하고 앱을 다시 빌드합니다. LAN 주소를 자동으로 선택하지 않습니다. 운영용 빌드는 별도 승인 후 `MYWEB_APP_TARGET=live`로 명시하며 HTTPS만 허용합니다.

## 로컬 API와 웹 미리보기 함께 쓰기

루트의 `./dev.sh`는 Core(4100)와 API(4101)를 함께 실행합니다. `--db-only`는 API를 실행하지 않습니다. 같은 환경에서 `./dev.sh`와 `pnpm web`을 동시에 시작하거나 Expo가 제안하는 다른 포트로 바꾸지 마세요.

예를 들어 별도의 로컬 개발 VM에 준비된 **격리된 시험용 사본**에서 `./dev.sh`를 실행하고, 개발 PC에서는 VM의 API와 HTTPS 포트만 루프백으로 전달합니다. 다음 예의 `test-vm`은 접근이 허용된 해당 VM의 SSH 이름입니다.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4101:127.0.0.1:4101 -L 127.0.0.1:4443:127.0.0.1:4443 test-vm
```

개발 PC에서 `http://127.0.0.1:4101/readyz`가 정상인지 확인하고 별도 터미널의 `frontend-app`에서 `pnpm web`을 실행합니다. 4100은 전달하지 않습니다. Core 보안 탭은 시험 환경의 인증서를 신뢰하는 브라우저에서만 확인합니다. 이미 독립 시험 API가 4101에 준비돼 있다면 VM이나 포트 전달은 필요하지 않습니다.

## 사용법

홈에서 로그인하거나 가입하고 대시보드에서 최근 업무와 통계를 확인합니다. 내 업무에서 조건을 선택한 뒤 **검색 적용**을 누릅니다. 편집 중 목록이나 홈으로 나가도 업무별 초안은 로그아웃할 때까지 남습니다. 초안은 메모리에만 있어 앱을 종료하면 사라지며, 취소하면 해당 초안만 지웁니다. 프로필 이름과 알림 수신 여부는 별도로 저장합니다.

앱으로 돌아왔을 때 연결을 확인하지 못하면 화면 위에 안내가 나타납니다. 읽던 화면과 초안은 그대로 쓸 수 있고, 저장과 삭제는 **다시 확인**이 성공한 뒤에 할 수 있습니다.

인증에는 `/api/v1/auth/app/*`를 사용합니다. 네이티브에서 로그인 유지를 선택한 경우에만 갱신 정보를 보안 저장소에 보관합니다. 웹 미리보기에서는 새로고침 시 로그인이 해제됩니다. 재설정 메일을 받으면 앱의 비밀번호 찾기에서 링크 전체를 직접 입력합니다. 변경은 기본 브라우저의 Core 보안 탭에서 별도로 로그인한 뒤 진행합니다. 메일 발송 설정이 없는 환경에서는 실제 메일 수신을 확인할 수 없습니다.

## 계약과 검사

코드는 `lib → features의 .ts → api → features의 .tsx → App` 순서로만 가져옵니다. 타입만 가져올 때도 같으며 `pnpm lint`가 역방향과 순환을 막습니다. 새 파일은 `src/lib`, `src/features`, `src/api` 중 한 곳에 두고 상대 경로에는 확장자를 적습니다.

공개 API가 바뀌면 `src/api/session.ts`(로그인 전 작업은 `src/api/registration.ts`)의 해당 메서드에서 HTTP 메서드·경로·성공 상태·전송할 키와 응답에서 읽을 값을 함께 수정합니다. `src/api/transport.ts`는 공개 API 주소, 인증 헤더, 취소와 대기 시간을 처리합니다. `tests/session.test.ts`에서 실제 요청과 잘못된 응답의 거절을 확인하세요.

입력 규칙은 `src/features`의 `.ts` 파일에서 Zod로 선언합니다. 화면에서는 `useValidation()`이 반환한 함수에 검사 결과, 안내 문구, 입력칸 ref를 순서대로 넘깁니다. 첫 오류는 확인창을 닫은 뒤 해당 입력칸으로 돌아가고, 통과한 값은 그대로 제출합니다. HTTP 응답은 입력 규칙으로 검사하지 않습니다.

```sh
pnpm exec expo install --check
pnpm lint
pnpm typecheck
pnpm test
MYWEB_APP_TARGET=local pnpm exec expo export --platform all --clear --output-dir dist/local
MYWEB_APP_TARGET=live pnpm exec expo export --platform all --clear --output-dir dist/live
python3 -B ../scripts/cli/check_app_bundle.py dist/local dist/live
```

`pnpm test`는 `src`의 모든 TypeScript 파일로 커버리지를 재며, 네 지표 중 하나라도 70% 미만이면 실패합니다. 마지막 명령은 Android·iOS 번들과 글꼴의 크기, 웹 번들에 들어간 API 주소를 확인합니다. `live` 내보내기는 주소 확인용이며 배포하지 않습니다.

서식과 import 순서는 `pnpm exec biome check --write .`로 고칩니다.

번들 내보내기는 실제 Android·iOS의 키보드, 뒤로가기, 저장소, 브라우저 복귀 및 네트워크 검증을 대신하지 않습니다.
