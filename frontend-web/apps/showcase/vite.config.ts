/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Showcase Nitro·Tailwind·Compiler와 Start import protection
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, type Plugin } from 'vite';
import { resolveShowcaseOrigin } from './src/lib/showcaseOrigins.ts';

const views = new Set<string>();
const compileErrors = new Set<string>();
const unexpectedBailouts = new Set<string>();
const outputDir = resolve(import.meta.dirname, 'dist/prod');

const compilerGate: Plugin = {
  name: 'showcase:compiler-runtime-gate',
  apply: 'build',
  /** @description 클라이언트 결과에 포함된 Compiler 런타임과 소스 컴파일 증거 */
  generateBundle(_output, bundle) {
    if (this.environment.name !== 'client') return;
    const hasRuntime = Object.values(bundle).some(
      (artifact) =>
        artifact.type === 'chunk' &&
        artifact.moduleIds.some((id) => id.endsWith('/react/compiler-runtime.js')),
    );
    if (!hasRuntime) this.error('React Compiler runtime missing from the Showcase client build');
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(
      resolve(outputDir, 'compiler-report.json'),
      `${JSON.stringify(
        {
          adapter: 'nitro',
          CompileSuccess: views.size,
          CompileError: compileErrors.size,
          unexpectedBailout: unexpectedBailouts.size,
          compilerRuntime: 'react/compiler-runtime',
          views: [...views].sort(),
          compileErrors: [...compileErrors].sort(),
          unexpectedBailouts: [...unexpectedBailouts].sort(),
        },
        null,
        2,
      )}\n`,
    );
  },
};

export default defineConfig(({ command }) => {
  const origin = resolveShowcaseOrigin(process.env.SHOWCASE_ORIGIN, process.env.APP_ENV);
  return {
    define: {
      __MYWEB_SHOWCASE_ORIGIN__: JSON.stringify(origin),
      'import.meta.env.VITE_SHOWCASE_CORE_ORIGIN': JSON.stringify(
        origin.startsWith('https:')
          ? 'https://hwiserver.duckdns.org'
          : 'https://web.localhost:4443',
      ),
    },
    server: { allowedHosts: ['showcase.localhost'], hmr: false },
    plugins: [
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
          output: { dir: resolve(outputDir, 'nitro') },
          plugins: [resolve(import.meta.dirname, 'src/server/nitroBoundary.ts')],
        }),
      babel({
        presets: [
          reactCompilerPreset({
            panicThreshold: 'all_errors',
            logger: {
              /** @description Showcase 뷰의 Compiler 컴파일과 bailout 집계 */
              logEvent(filename, event) {
                const file = filename?.split('/src/')[1];
                if (!file) return;
                const location = `${file}:${'fnLoc' in event ? (event.fnLoc?.start.line ?? 0) : 0}`;
                if (event.kind === 'CompileSuccess' && file.endsWith('/-view.tsx'))
                  views.add(`${file}:${event.fnName}`);
                if (event.kind === 'CompileError' || event.kind === 'PipelineError')
                  compileErrors.add(location);
                if (event.kind === 'CompileSkip' && file.endsWith('/-view.tsx'))
                  unexpectedBailouts.add(`${location}:${event.reason}`);
              },
            },
          }),
        ],
      }),
      react(),
      compilerGate,
    ],
  };
});
