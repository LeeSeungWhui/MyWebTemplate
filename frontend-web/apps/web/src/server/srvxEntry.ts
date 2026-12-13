/**
 * 파일명: src/server/srvxEntry.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: srvx 운영 산출물의 정적 파일 및 Start SSR 진입점
 */

import '@tanstack/react-start/server-only';

import { fileURLToPath } from 'node:url';
import handler from '@tanstack/react-start/server-entry';
import { serve } from 'srvx/node';
import { staticMiddleware } from 'srvx/static';
import { assertProductionConfiguration } from './originPolicy.server.ts';
import { rejectRawRequest } from './requestBoundary.ts';

if (import.meta.main) {
  assertProductionConfiguration();
  const server = serve({
    hostname: '127.0.0.1',
    port: Number(process.env.PORT ?? '4100'),
    gracefulShutdown: true,
    trustProxy: false,
    middleware: [
      (request, nextHandler) => rejectRawRequest(request) ?? nextHandler(),
      staticMiddleware({
        dir: fileURLToPath(new URL('../client', import.meta.url)),
        compress: false,
      }),
    ],
    fetch: handler.fetch,
  });
  await server.ready();
}

export { handler as default };
