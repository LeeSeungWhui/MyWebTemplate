/**
 * 파일명: src/server/nitroBoundary.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 리스너 부팅 이전의 Showcase 공개 Origin 검증
 */

import '@tanstack/react-start/server-only';

import { definePlugin } from 'nitro';
import { isServerFunctionPath } from '../lib/reservedRoutes';
import './origin.server';

/** @description Nitro가 문서 또는 리소스를 선택하기 전 예약 경로 차단 */
export default definePlugin((nitroApp) => {
  const serveInbound = nitroApp.fetch.bind(nitroApp);
  nitroApp.fetch = (request) => {
    if (isServerFunctionPath(new URL(request.url).pathname)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
    }
    return serveInbound(request);
  };
});
