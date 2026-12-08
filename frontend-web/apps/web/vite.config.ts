/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core Start 빌드, React Compiler 정책 및 클라이언트 서버 경계
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { type Connect, defineConfig, loadEnv, type Plugin } from 'vite';
import { rawTargetRejection } from './src/lib/api/requestTarget.ts';
import { resolveShowcaseUrl } from './src/lib/showcaseUrl.ts';

const coreViewSuccesses = new Set<string>();
const compileErrors = new Set<string>();
const unexpectedBailouts = new Set<string>();

/** @description Start 변환 전 origin-form 및 서버 함수 주소 제한 */
const requestTargetBoundary: Plugin = {
  name: 'myweb:raw-request-target',
  configureServer(server) {
    installRequestBoundary(server.middlewares);
  },
  configurePreviewServer(server) {
    installRequestBoundary(server.middlewares);
  },
};

/** @description Node의 원본 request-target을 WHATWG 정규화 이전에 검증 */
function installRequestBoundary(middlewares: Connect.Server): void {
  middlewares.use((request, response, next) => {
    const status = rawTargetRejection(request.url ?? '');
    if (status) {
      response.writeHead(status, { 'Cache-Control': 'private, no-store' }).end();
      return;
    }
    next();
  });
}

/** @description 어댑터마다 실제 클라이언트 번들의 Compiler 계측 저장 */
function compilerRuntimeGate(outputDir: string, adapter: 'nitro' | 'srvx'): Plugin {
  return {
    name: 'myweb:compiler-runtime-gate',
    apply: 'build',
    /** @description 클라이언트 번들의 React Compiler 런타임 포함 검증 */
    generateBundle(_output, bundle) {
      if (this.environment.name !== 'client') return;

      const hasCompilerRuntime = Object.values(bundle).some(
        (artifact) =>
          artifact.type === 'chunk' &&
          artifact.moduleIds.some((moduleId) => moduleId.endsWith('/react/compiler-runtime.js')),
      );
      if (!hasCompilerRuntime) this.error('React Compiler runtime missing from the client build');
      this.info('React Compiler runtime present in the client build');
      const reportPath = resolve(outputDir, 'compiler-report.json');
      mkdirSync(outputDir, { recursive: true });
      writeFileSync(
        reportPath,
        `${JSON.stringify(
          {
            adapter,
            CompileSuccess: coreViewSuccesses.size,
            CompileError: compileErrors.size,
            unexpectedBailout: unexpectedBailouts.size,
            compilerRuntime: 'react/compiler-runtime',
            views: [...coreViewSuccesses].sort(),
            compileErrors: [...compileErrors].sort(),
            unexpectedBailouts: [...unexpectedBailouts].sort(),
          },
          null,
          2,
        )}\n`,
      );
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const isBuild = command === 'build';
  const adapter = mode === 'srvx' || mode === 'prod-srvx' ? 'srvx' : 'nitro';
  const usesNitro = isBuild && adapter === 'nitro';
  const buildTarget = mode === 'nitro' || mode === 'srvx' ? mode : 'prod';
  const outputDir = resolve(import.meta.dirname, 'dist', buildTarget);
  const { VITE_SHOWCASE_URL } = loadEnv(mode, import.meta.dirname, 'VITE_SHOWCASE_URL');
  const showcaseUrl = resolveShowcaseUrl(VITE_SHOWCASE_URL);

  return {
    define: { 'import.meta.env.VITE_SHOWCASE_URL': JSON.stringify(showcaseUrl) },
    // Nitro treats Vite's outDir as public input. Do not point it at the artifact parent.
    ...(usesNitro ? {} : { build: { outDir: outputDir } }),
    plugins: [
      requestTargetBoundary,
      tailwindcss(),
      tanstackStart({
        ...(isBuild && adapter === 'srvx' ? { server: { entry: './server/srvxEntry.ts' } } : {}),
        importProtection: {
          behavior: 'error',
          client: { files: ['**/*.server.*', '**/server/**'] },
        },
      }),
      usesNitro &&
        nitro({
          preset: 'node-server',
          output: { dir: resolve(outputDir, 'nitro') },
          plugins: [resolve(import.meta.dirname, 'src/server/nitroBoundary.ts')],
        }),
      babel({
        presets: [
          reactCompilerPreset({
            panicThreshold: 'all_errors',
            logger: {
              /** @description 빌드 중 Core 컴포넌트 컴파일 결과 기록 */
              logEvent(filename, event) {
                const source = filename?.split('/src/').at(-1);
                if (!filename?.includes('/src/') || !source) return;
                const location = `${source}:${'fnLoc' in event ? (event.fnLoc?.start.line ?? 0) : 0}`;
                if (event.kind === 'CompileSuccess' && source.endsWith('/-view.tsx')) {
                  coreViewSuccesses.add(`${source}:${event.fnName}`);
                }
                if (event.kind === 'CompileError' || event.kind === 'PipelineError') {
                  compileErrors.add(location);
                }
                if (event.kind === 'CompileSkip' && source.endsWith('/-view.tsx')) {
                  unexpectedBailouts.add(`${location}:${event.reason}`);
                }
              },
            },
          }),
        ],
      }),
      react(),
      compilerRuntimeGate(outputDir, adapter),
    ],
  };
});
