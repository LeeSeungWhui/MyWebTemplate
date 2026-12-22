/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Core Start 빌드, React Compiler 정책 및 클라이언트 서버 경계
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { type Connect, defineConfig, loadEnv, type Plugin } from 'vite';
import { project } from '../../project.ts';
import { rawTargetRejection } from './src/lib/api/rawTargetRejection.ts';
import { resolveShowcaseUrl } from './src/lib/showcaseUrl.ts';

const APP_ROOT = resolve(import.meta.dirname, 'src');
const UI_ROOT = resolve(import.meta.dirname, '../../packages/ui/src');

/** Compiler 계측 결과 저장소 */
interface CompilerCollector {
  /** -view.tsx 컴파일 성공 식별자 */
  viewSuccesses: Set<string>;
  /** -view.tsx 컴파일 오류 식별자 */
  compileErrors: Set<string>;
  /** -view.tsx 예기치 않은 bailout 식별자 */
  unexpectedBailouts: Set<string>;
  /** 공통 UI 컴포넌트 컴파일 성공 식별자 */
  uiSuccesses: Set<string>;
  /** 공통 UI 컴포넌트 컴파일 오류 식별자 */
  uiCompileErrors: Set<string>;
  /** 공통 UI 컴포넌트 예기치 않은 bailout 식별자 */
  uiUnexpectedBailouts: Set<string>;
  /** 공통 폼 어댑터 컴파일 성공 식별자 */
  formSuccesses: Set<string>;
  /** 공통 폼 어댑터 컴파일 오류 식별자 */
  formCompileErrors: Set<string>;
  /** 공통 폼 어댑터 예기치 않은 bailout 식별자 */
  formUnexpectedBailouts: Set<string>;
}

/** 계측 대상 소스의 보고 식별자 */
interface SourceIdentity {
  /** 저장소 상대 정규 경로 */
  key: string;
  /** 계측 분류 */
  bucket: 'ui' | 'form';
}

/**
 * @description Compiler 계측 결과 저장소 생성
 * @returns 비어 있는 계측 결과 저장소
 * @throws 없음
 */
const createCompilerCollector = (): CompilerCollector => ({
  viewSuccesses: new Set<string>(),
  compileErrors: new Set<string>(),
  unexpectedBailouts: new Set<string>(),
  uiSuccesses: new Set<string>(),
  uiCompileErrors: new Set<string>(),
  uiUnexpectedBailouts: new Set<string>(),
  formSuccesses: new Set<string>(),
  formCompileErrors: new Set<string>(),
  formUnexpectedBailouts: new Set<string>(),
});

/**
 * @description 공통 UI 컴포넌트·폼 어댑터 소스의 보고 식별자 계산
 * @param filename - Compiler가 전달한 절대 파일 경로
 * @returns 저장소 상대 경로와 계측 분류 또는 대상 아님
 * @throws 없음
 */
const identifySource = (filename: string | null | undefined): SourceIdentity | undefined => {
  if (!filename || filename.includes('?') || !filename.endsWith('.tsx')) return undefined;
  const uiRelative = relative(UI_ROOT, filename);
  if (uiRelative.startsWith('..') || uiRelative.startsWith(sep)) return undefined;
  const [top, ...pathSegmentList] = uiRelative.split(sep);
  if (pathSegmentList.length === 0 || (top !== 'components' && top !== 'form')) return undefined;
  return {
    key: `packages/ui/src/${[top, ...pathSegmentList].join('/')}`,
    bucket: top === 'form' ? 'form' : 'ui',
  };
};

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

/**
 * @description 어댑터마다 실제 클라이언트 번들의 Compiler 계측 저장
 * @param collector - 빌드 단위 계측 결과 저장소
 * @param outputDir - Nitro·srvx 산출물 루트
 * @param adapter - 서버 어댑터 종류
 * @returns 클라이언트 환경에서만 실행되는 Compiler 게이트 플러그인
 * @throws 없음
 */
const createCompilerRuntimeGate = (
  collector: CompilerCollector,
  outputDir: string,
  adapter: 'nitro' | 'srvx',
): Plugin => ({
  name: 'myweb:compiler-runtime-gate',
  apply: 'build',
  applyToEnvironment: (environment) => environment.name === 'client',
  /** @description 클라이언트 번들의 React Compiler 런타임 포함 검증 */
  generateBundle: (_output, bundle) => {
    const uiReachedList = new Set<string>();
    const formReachedList = new Set<string>();
    let hasCompilerRuntime = false;
    for (const artifact of Object.values(bundle)) {
      if (artifact.type !== 'chunk') continue;
      for (const id of artifact.moduleIds) {
        if (id.endsWith('/react/compiler-runtime.js')) hasCompilerRuntime = true;
        const identity = identifySource(id);
        if (identity?.bucket === 'ui') uiReachedList.add(identity.key);
        if (identity?.bucket === 'form') formReachedList.add(identity.key);
      }
    }
    if (!hasCompilerRuntime) throw new Error('React Compiler runtime missing from the client build');
    const reportPath = resolve(outputDir, 'compiler-report.json');
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(
      reportPath,
      `${JSON.stringify(
        {
          adapter,
          CompileSuccess: collector.viewSuccesses.size,
          CompileError: collector.compileErrors.size,
          unexpectedBailout: collector.unexpectedBailouts.size,
          compilerRuntime: 'react/compiler-runtime',
          views: [...collector.viewSuccesses].sort(),
          compileErrors: [...collector.compileErrors].sort(),
          ui: {
            reached: [...uiReachedList].sort(),
            successes: [...collector.uiSuccesses].filter((sourceKey) => uiReachedList.has(sourceKey)).sort(),
            unreached: [...collector.uiSuccesses].filter((sourceKey) => !uiReachedList.has(sourceKey)).sort(),
            CompileSuccess: collector.uiSuccesses.size,
            CompileError: collector.uiCompileErrors.size,
            unexpectedBailout: collector.uiUnexpectedBailouts.size,
            compileErrors: [...collector.uiCompileErrors].sort(),
            unexpectedBailouts: [...collector.uiUnexpectedBailouts].sort(),
          },
          form: {
            reached: [...formReachedList].sort(),
            successes: [...collector.formSuccesses].filter((sourceKey) => formReachedList.has(sourceKey)).sort(),
            unreached: [...collector.formSuccesses].filter((sourceKey) => !formReachedList.has(sourceKey)).sort(),
            CompileSuccess: collector.formSuccesses.size,
            CompileError: collector.formCompileErrors.size,
            unexpectedBailout: collector.formUnexpectedBailouts.size,
            compileErrors: [...collector.formCompileErrors].sort(),
            unexpectedBailouts: [...collector.formUnexpectedBailouts].sort(),
          },
          unexpectedBailouts: [...collector.unexpectedBailouts].sort(),
        },
        null,
        2,
      )}\n`,
    );
  },
});

/**
 * @description Babel Compiler 로거가 기록하는 파일·이벤트 계측
 * @param collector - 빌드 단위 계측 결과 저장소
 * @param filename - Compiler가 전달한 절대 파일 경로
 * @param event - 컴파일 성공·오류·건너뜀 이벤트
 * @returns 없음
 * @throws 없음
 */
const recordCompilerEvent = (
  collector: CompilerCollector,
  filename: string | null | undefined,
  event: { kind: string; fnName?: string | null; fnLoc?: { start: { line: number } } | null; reason?: string | null },
): void => {
  const line = event.fnLoc?.start.line ?? 0;
  const shared = identifySource(filename);
  if (shared) {
    const location = `${shared.key}:${line}`;
    const successes = shared.bucket === 'form' ? collector.formSuccesses : collector.uiSuccesses;
    const errors = shared.bucket === 'form' ? collector.formCompileErrors : collector.uiCompileErrors;
    const bailouts = shared.bucket === 'form' ? collector.formUnexpectedBailouts : collector.uiUnexpectedBailouts;
    if (event.kind === 'CompileSuccess') successes.add(shared.key);
    if (event.kind === 'CompileError' || event.kind === 'PipelineError') errors.add(location);
    if (event.kind === 'CompileSkip') bailouts.add(`${location}:${event.reason}`);
  }
  const source = filename?.split('/src/').at(-1);
  if (!filename?.includes('/src/') || !source) return;
  const location = `${source}:${line}`;
  if (event.kind === 'CompileError' || event.kind === 'PipelineError') {
    collector.compileErrors.add(location);
  }
  if (event.kind === 'CompileSuccess' && source.endsWith('/-view.tsx')) {
    collector.viewSuccesses.add(source);
  }
  if (event.kind === 'CompileSkip' && source.endsWith('/-view.tsx')) {
    collector.unexpectedBailouts.add(`${location}:${event.reason}`);
  }
};

export default defineConfig(({ command, mode }) => {
  const collector = createCompilerCollector();
  const isBuild = command === 'build';
  const adapter = mode === 'srvx' || mode === 'prod-srvx' ? 'srvx' : 'nitro';
  const usesNitro = isBuild && adapter === 'nitro';
  const buildTarget = mode === 'nitro' || mode === 'srvx' ? mode : 'prod';
  const outputDir = resolve(import.meta.dirname, 'dist', buildTarget);
  const { VITE_SHOWCASE_URL: showcaseUrlInput } = loadEnv(mode, import.meta.dirname, 'VITE_SHOWCASE_URL');
  const showcaseUrl = resolveShowcaseUrl(showcaseUrlInput);

  return {
    define: {
      'import.meta.env.VITE_PROJECT_NAME': JSON.stringify(project.name),
      'import.meta.env.VITE_SHOWCASE_URL': JSON.stringify(showcaseUrl),
    },
    resolve: { alias: { '@': APP_ROOT } },
    ssr: { noExternal: ['@myweb/ui'] },
    // Nitro treats Vite's outDir as public input. Do not point it at the artifact parent.
    ...(usesNitro ? {} : { build: { outDir: outputDir } }),
    plugins: [
      requestTargetBoundaryPluginObj,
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
              logEvent: (filename, event) => {
                recordCompilerEvent(collector, filename, event);
              },
            },
          }),
        ],
      }),
      react(),
      createCompilerRuntimeGate(collector, outputDir, adapter),
    ],
  };
});
