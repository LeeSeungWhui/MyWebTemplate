# Showcase 호스트 격리

[RFC 6265 §8.5](https://www.rfc-editor.org/rfc/rfc6265#section-8.5)에 따라 쿠키는 포트로 격리되지 않습니다. Core의 host-only 인증 쿠키는 동일 호스트의 다른 포트에는 전달될 수 있으므로 Showcase에는 **별도 호스트명**을 사용합니다. 양쪽의 선호 쿠키 또한 각각 host-only로 저장합니다. 쿠키에 공유 `Domain`을 설정하지 않습니다.

| 환경 | Core 공개 Origin | Showcase 공개 Origin | Showcase 리스너 |
| --- | --- | --- | --- |
| Stage 3 격리 실행 | `https://web.localhost:4443` | `http://showcase.localhost:4110` | `127.0.0.1:4110` |
| Stage 4 승인 후 | `https://hwiserver.duckdns.org` | `https://showcase.hwiserver.duckdns.org` | `127.0.0.1:4010` |

Showcase는 `SHOWCASE_ORIGIN`을 별도로 지정하고 Core `PUBLIC_ORIGIN`이나 요청 Host를 설정의 근거로 쓰지 않습니다. Core는 변경 BFF 요청에 설정에 등록된 정확한 Core Origin만 허용합니다. 브라우저에서 Showcase가 Core로 요청하면 목적지의 쿠키가 실릴 수 있으므로 호스트 분리로 Core의 Origin 검사를 대체할 수 없습니다.

`APP_ENV=dev/test/prod` 모두 로컬 정적 픽스처만 제공합니다. CRUD·폼·관리 데모는 브라우저의 메모리만 수정하며 새로고침하면 복원됩니다. Showcase 런타임에 Backend Origin, 세션 키 또는 DB 자격을 설정하지 않습니다. 파일·스타일·PDF worker는 해당 Origin에서 배포합니다. 운영 전용 HTTPS nginx vhost와 TLS 인증서를 Core와 별도로 구성해 Showcase 리스너만 프록시합니다. 이 문서는 해당 구성을 실행하거나 운영 컷오버를 승인하지 않습니다.

Showcase `build:prod`에는 표의 `SHOWCASE_ORIGIN`과 `APP_ENV=prod`를 명시합니다. 로컬 검증과 운영은 서로 다른 Origin을 내장한 산출물을 **별도로 빌드**합니다. 산출물 기동 시 동일 `SHOWCASE_ORIGIN`을 다시 제공해야 합니다. `APP_ENV`는 `dev`, `test`, `prod`만 허용하며, 운영 Origin은 `prod`에서만 허용합니다. 값 누락·오타·빌드/런타임 Origin 불일치는 리스너 기동 전에 거부합니다.

Stage 4 승인 후 운영 산출물은 `APP_ENV=prod SHOWCASE_ORIGIN=https://showcase.hwiserver.duckdns.org NITRO_HOST=127.0.0.1 NITRO_PORT=4010`으로 실행합니다. 위 공개 HTTPS vhost에서 이 루프백 포트에만 프록시합니다.

Core의 릴리스 빌드에는 표에 맞는 `VITE_SHOWCASE_URL`을 지정합니다. 비어 있지 않은 값은 표의 두 정확한 Origin 중 하나여야 하며, 경로·쿼리·해시·후행 슬래시·오타가 있으면 빌드가 실패합니다. 값이 비어 있거나 미설정인 OFF 빌드는 소비자용 Core 단독 회귀 검사에만 사용합니다. 로컬 HTTP 쿠키 격리 증거는 운영 HTTPS 검증을 대체하지 않습니다.
