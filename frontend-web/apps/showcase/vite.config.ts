/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Showcase Nitro·Tailwind·Compiler와 Start import protection
 */

import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig } from 'vite';
import { project } from '../../project.ts';
import { createCompilerTelemetry } from '../../tools/compilerTelemetry.ts';
import { resolveShowcaseOrigin } from './src/lib/showcaseOrigins.ts';

const OUTPUT_DIR = resolve(import.meta.dirname, 'dist/prod');

export default defineConfig(({ command }) => {
  const compilerTelemetry = createCompilerTelemetry({
    sourceFolders: {
      ui: 'packages/ui/src/components',
      form: 'packages/ui/src/form',
      components: 'apps/showcase/src/components',
      localForm: 'apps/showcase/src/lib/form',
    },
    outputDir: OUTPUT_DIR,
  });
  const origin = resolveShowcaseOrigin(process.env.SHOWCASE_ORIGIN, process.env.APP_ENV, {
    local: project.local.showcase,
    live: project.live.showcase,
  });
  return {
    define: {
      __MYWEB_SHOWCASE_ORIGIN__: JSON.stringify(origin),
      'import.meta.env.VITE_PROJECT_NAME': JSON.stringify(project.name),
      'import.meta.env.VITE_LOCAL_SHOWCASE_ORIGIN': JSON.stringify(project.local.showcase),
      'import.meta.env.VITE_LIVE_SHOWCASE_ORIGIN': JSON.stringify(project.live.showcase),
      'import.meta.env.VITE_SHOWCASE_CORE_ORIGIN': JSON.stringify(
        origin === project.live.showcase ? project.live.core : project.local.core,
      ),
    },
    server: { allowedHosts: [new URL(project.local.showcase).hostname], hmr: false },
    ssr: { noExternal: ['@myweb/ui'] },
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
