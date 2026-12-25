/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Core Start 빌드, React Compiler 정책 및 클라이언트 서버 경계
 */

import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { type Connect, defineConfig, loadEnv, type Plugin } from 'vite';
import { project } from '../../project.ts';
import { createCompilerTelemetry } from '../../tools/compilerTelemetry.ts';
import { rawTargetRejection } from './src/lib/api/rawTargetRejection.ts';
import { resolveShowcaseUrl } from './src/lib/showcaseUrl.ts';

const OUTPUT_DIR = resolve(import.meta.dirname, 'dist/prod');

/** @description Start 변환 전 origin-form 및 서버 함수 주소 제한 */
const requestTargetBoundaryPluginObj: Plugin = {
  name: 'myweb:raw-request-target',
  configureServer: (server) => {
    installRequestBoundary(server.middlewares);
  },
  configurePreviewServer: (server) => {
    installRequestBoundary(server.middlewares);
  },
};

/**
 * @description Node의 원본 request-target을 WHATWG 정규화 이전에 검증
 * @param middlewares - 개발·미리보기 Connect 미들웨어 스택
 * @returns 없음
 * @throws 없음
 */
const installRequestBoundary = (middlewares: Connect.Server): void => {
  middlewares.use((request, serverResponse, nextMiddleware) => {
    const status = rawTargetRejection(request.url ?? '');
    if (status) {
      serverResponse.writeHead(status, { 'Cache-Control': 'private, no-store' }).end();
      return;
    }
    nextMiddleware();
  });
};

export default defineConfig(({ command, mode }) => {
  const compilerTelemetry = createCompilerTelemetry({
    sourceFolders: { ui: 'packages/ui/src/components', form: 'packages/ui/src/form' },
    outputDir: OUTPUT_DIR,
  });
  const { VITE_SHOWCASE_URL: showcaseUrlInput } = loadEnv(mode, import.meta.dirname, 'VITE_SHOWCASE_URL');
  const showcaseUrl = resolveShowcaseUrl(showcaseUrlInput);

  return {
    define: {
      'import.meta.env.VITE_PROJECT_NAME': JSON.stringify(project.name),
      'import.meta.env.VITE_SHOWCASE_URL': JSON.stringify(showcaseUrl),
    },
    ssr: { noExternal: ['@myweb/ui'] },
    // Nitro treats Vite's outDir as public input. Do not point it at the artifact parent.
    plugins: [
      requestTargetBoundaryPluginObj,
      tailwindcss(),
      tanstackStart({
        importProtection: {
          behavior: 'error',
          client: { files: ['**/*.server.*', '**/server/**'] },
        },
      }),
      command === 'build' &&
        nitro({
          preset: 'node-server',
          output: { dir: resolve(OUTPUT_DIR, 'nitro') },
          plugins: [resolve(import.meta.dirname, 'src/server/nitroBoundary.ts')],
        }),
      babel({
        presets: [
          reactCompilerPreset({
            panicThreshold: 'all_errors',
            logger: compilerTelemetry.logger,
          }),
        ],
      }),
      react(),
      compilerTelemetry.plugin,
    ],
  };
});
