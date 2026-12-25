/**
 * 파일명: src/server/nitroBoundary.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 리스너 부팅 이전의 Showcase 공개 Origin 검증
 */

import '@tanstack/react-start/server-only';

import { definePlugin } from 'nitro';
import { isServerFunctionPath } from '../lib/reservedRoutes.ts';
import './origin.server.ts';

const nitroBoundaryPlugin = definePlugin((nitroApp) => {
  const serveInbound = nitroApp.fetch.bind(nitroApp);
  nitroApp.fetch = (request) => {
    if (isServerFunctionPath(new URL(request.url).pathname)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
    }
    return serveInbound(request);
  };
});

export { nitroBoundaryPlugin as default };
