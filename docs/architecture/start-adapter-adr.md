# ADR — Core 운영 빌드 어댑터: Nitro

- Unit: `FE-WEB-START-003` (`V2-003`), TC-START-007
- 결정: **Nitro `node-server` 채택**. `@myweb/web build:prod`는 `vite build --mode prod-nitro`에 고정한다.
- 근거: [산출물 실측](../../output/go-check/fe-web-start-003/artifact-results.json) · [빌드 경고 집계](../../output/go-check/fe-web-start-003/build-warning-counts.log) · [G1–G7 판정](../../output/go-check/fe-web-start-003/poc-gate-verdict.json)

## 비교

Vite 8.4.1, Node 26.3.0, 동일 Core 소스·격리 백엔드·Chrome 158. Nitro·srvx·채택 빌드를 순서대로 **실제 Node 엔트리**로 `127.0.0.1:4100`에 띄웠다. 백엔드는 `127.0.0.1:4101`과 `mywebtemplate_test`만 사용했다. `vite dev`/`vite preview`는 사용하지 않았다.

| 항목 | Nitro 3.0.261103-rc | srvx 1.0.8 | 채택 `build:prod` 재실행 |
| --- | --- | --- | --- |
| 빌드 / 경고 | exit 0 / 0건 | exit 0 / 0건 | exit 0 / 0건 |
| 정적 CSS, JS, PNG | 3/3 HTTP 200, MIME 일치 | 3/3 HTTP 200, MIME 일치 | 3/3 HTTP 200, MIME 일치 |
| 정적 크기 (CSS / JS / PNG) | 12,381 / 441,282 / 1,053 B | 같은 크기 | 같은 크기 |
| `/login` SSR 표본 2회 | chunked, 각 2청크·3,671 B | chunked, 각 2청크·3,671 B | chunked, 각 2청크·3,671 B |
| 첫 본문 청크 (표본 순서) | 17 / 4 ms | 28 / 4 ms | 16 / 4 ms |
| CSP와 브라우저 | 문서당 script 3/3 일치, 요청 간 nonce 상이, `unsafe-inline` 0, hydration 오류 0 | 동일 | 동일 |
| 보안 헤더 | CSP `frame-ancestors 'none'`, HSTS, `nosniff`, Referrer-Policy, `private, no-store` | 동일 | 동일 |
| 원본 target·RPC·Origin 거부 | 16건, upstream 0 | 16건, upstream 0 | 16건, upstream 0 |
| `Set-Cookie` 원시 헤더 | 개별 HttpOnly 2줄, 병합·손실 0 | 개별 HttpOnly 2줄, 병합·손실 0 | 개별 HttpOnly 2줄, 병합·손실 0 |
| 진행 중 로그인 `SIGTERM` | 응답 200 완료 → exit 0, 1,011 ms | 응답 200 완료 → exit 0, 1,013 ms | 응답 200 완료 → exit 0, 1,011 ms |
| 로그인 → 목록 → 필터 → 로그아웃 | PASS | PASS | PASS |

두 후보가 모두 통과했으므로 사전 결정 규칙에 따라 Nitro를 선택했다. 위 지연은 루프백 단일 실행의 표본이며 우열이나 처리량 기준이 아니다. Nitro Node 프리셋도 하부 HTTP 서버에서 srvx를 사용한다. 비교 대상은 Nitro의 번들·정적 경로·SSR 연결과 srvx 직접 연결이다.

## 실행 및 종료 계약

- 프로젝트 루트에서 `source ./env.sh` 후 `pnpm -C frontend-web --filter @myweb/web run build:prod`. 배포 단위는 `frontend-web/apps/web/dist/prod/nitro/` 전체이며 Node 엔트리는 그 아래 `server/index.mjs`다. `start:prod`는 기본적으로 `127.0.0.1:4100`을 사용한다. 서비스 관리자는 `NITRO_HOST=127.0.0.1`과 해당 단계의 `NITRO_PORT`를 명시한다. 출력 파일을 직접 시작할 경우 Nitro의 기본 포트에 의존하지 않는다.
- 비교 명령 `build:nitro`는 `dist/nitro/nitro/server/index.mjs`, `build:srvx`는 `dist/srvx/server/srvxEntry.js`와 `dist/srvx/client/`를 만든다. srvx 후보는 Node에서 그 엔트리를 직접 실행하며 로컬 `PORT=4100`과 워크스페이스 런타임 의존성을 사용한다. 빌드나 시작 실패를 dev 서버나 다른 후보로 자동 대체하지 않는다.
- 서비스 관리자는 최종 Node 프로세스에 `SIGTERM`을 전달한다. 검증 환경은 `SERVER_SHUTDOWN_TIMEOUT=5`(초)로 실행했다. 리스너 닫힘 후 이미 업스트림에 진입한 요청의 남은 바디를 보내고, 응답 종료와 프로세스 exit 0을 각각 확인했다. 운영 stop timeout은 애플리케이션 drain 제한보다 길게 두며 Nitro의 srvx 기본 signal 처리에 영향을 주는 `CI`/`TEST`를 운영 서비스에 전파하지 않는다.
- `APP_ENV=prod`는 운영 서비스의 **런타임 환경**에 명시한다. Vite 빌드 모드나 `NODE_ENV=production`만 지정해도 보안 운영 모드가 자동으로 갖춰진다고 가정하지 않는다. `PUBLIC_ORIGIN`도 canonical HTTPS 출처를 명시한다(Stage 1 스모크만 `http://127.0.0.1:4100`). 누락 시 의도와 다른 Origin/쿠키 보안 정책이 적용될 수 있다. 운영 배포 전 환경 및 모드의 실제 차단 동작을 별도 검사한다.
- **`MYWEB_TRUST_LOOPBACK_PROXY`**: 미설정 또는 `0`이 기본이고 전달 IP 헤더를 신뢰하지 않는다. `1`은 Web 리스너가 루프백으로 제한되고 **신뢰 nginx만 유입 경로**이며 nginx가 수신 `X-MyWeb-*`를 제거하고 전달 IP 헤더를 통제하는 경우에만 설정한다. 실제 소켓 peer가 loopback일 때만 유효한 `X-Real-IP` → `X-Forwarded-For` 끝 값 → 정규화한 peer 순으로 선택한다. 비루프백 peer에서는 헤더를 무시한다. `APP_ENV`가 이 opt-in을 대신하지 않는다. 이번 실측은 `0`에서 헤더 입력 무시를 확인했다.

## 주의 및 남은 경계

- Nitro가 Vite `build.outDir`을 공개 자산 입력으로 사용할 수 있다. Nitro에 어댑터 출력의 상위 디렉터리를 Vite `outDir`로 넘기지 않는다. 정적 배포물의 서버 파일·Compiler 계측 파일 미포함을 실측에 포함했다.
- Nitro는 RC 버전이므로 Vite/Nitro/Start 변경 시 두 후보와 전체 G7을 다시 실행한다. Node ingress는 브라우저 라우팅·자산 변환 전 원본 target과 예약 `/_serverFn` 경로를 검사한다. 운영 프록시에서도 원본 target 정규화·전달 순서를 따로 확인해야 한다.
- 이 ADR은 Stage 1 어댑터를 선택하는 문서다. Stage 1 고정 업스트림과 v1 쿠키의 HTTP 증거는 운영 TLS, 최종 `__Host-sid`/PostgreSQL 17 상태 저장소(2026-12-08 Redis/Valkey 제거 결정 반영), 또는 실제 배포 승인을 대신하지 않는다.

참고: [TanStack Start hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting#nitro), [Nitro Node 프리셋](https://nitro.build/deploy/runtimes/node), [srvx middleware](https://srvx.h3.dev/raw/guide/middleware.md).
