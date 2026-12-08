/**
 * 파일명: packages/api-codegen/generate.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: OpenAPI 정본 기반 Core SDK 갱신 명령
 */

import { contractPath, generateSdk, sdkPath } from './sdk.mjs';

await generateSdk(contractPath, sdkPath);
