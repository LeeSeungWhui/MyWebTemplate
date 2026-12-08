/**
 * 파일명: packages/api-codegen/sdk.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core SDK 생성기와 계약·출력 경로 정본
 */

import { fileURLToPath } from 'node:url';
import { createClient } from '@hey-api/openapi-ts';

const contractPath = fileURLToPath(new URL('../../../docs/contracts/api-v1.openapi.json', import.meta.url));
const sdkPath = fileURLToPath(new URL('../../apps/web/src/lib/api/generated/', import.meta.url));

/** @description OpenAPI 계약의 SDK, fetch 클라이언트 및 TanStack Query 옵션 생성 */
async function generateSdk(input, output) {
  await createClient({
    input,
    output: { path: output, clean: true },
    plugins: [
      '@hey-api/typescript',
      { name: '@hey-api/client-fetch', baseUrl: false },
      { name: '@hey-api/sdk', client: false },
      '@tanstack/react-query',
    ],
  });
}

export { contractPath, generateSdk, sdkPath };
