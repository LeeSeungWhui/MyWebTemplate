/**
 * 파일명: src/server/nitroBoundary.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Nitro Node 서버의 H3 라우팅 및 정적 파일 처리 전 원본 요청 보호
 */

import '@tanstack/react-start/server-only';

import { definePlugin } from 'nitro';
import { assertProductionConfiguration } from './originPolicy.server.ts';
import { rejectRawRequest } from './requestBoundary.ts';

assertProductionConfiguration();

// Native Node preset captures this handler after synchronous Nitro plugins initialize.
export default definePlugin((nitroApp) => {
  const handle = nitroApp.fetch.bind(nitroApp);
  nitroApp.fetch = (request) => rejectRawRequest(request) ?? handle(request);
});
