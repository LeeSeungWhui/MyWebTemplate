/**
 * 파일명: src/routes/api/bff.$.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: BFF HTTP 진입점의 수동 CSRF 및 원본 URL 전송 경계
 */

import { createFileRoute } from '@tanstack/react-router';
import { createMiddleware } from '@tanstack/react-start';
import { bffError } from '../../server/bffError.server.ts';
import { forwardBff } from '../../server/bffTransport.server.ts';
import { isBffOriginAllowed } from '../../server/originPolicy.server.ts';

const csrf = createMiddleware().server(({ request, next: nextHandler }) => {
  if (!isBffOriginAllowed(request)) return bffError(403);
  return nextHandler();
});

export const Route = createFileRoute('/api/bff/$')({
  server: {
    middleware: [csrf],
    handlers: {
      /** @description 메서드·경로·헤더 정책을 거친 BFF 요청 전달 */
      ANY: ({ request }) => forwardBff(request, request),
    },
  },
});
