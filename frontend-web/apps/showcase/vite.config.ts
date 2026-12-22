/**
 * 파일명: vite.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Showcase Nitro·Tailwind·Compiler와 Start import protection
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, type Plugin } from 'vite';
import { project } from '../../project.ts';
import { resolveShowcaseOrigin } from './src/lib/showcaseOrigins.ts';

const APP_ROOT = resolve(import.meta.dirname, 'src');
const UI_ROOT = resolve(import.meta.dirname, '../../packages/ui/src');
const OUTPUT_DIR = resolve(import.meta.dirname, 'dist/prod');

/** 계측 대상 소스의 보고 식별자 */
interface SourceIdentity {
  /** 저장소 상대 정규 경로 */
  key: string;
  /** 계측 분류 */
  bucket: 'ui' | 'form' | 'components' | 'localForm';
}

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
  /** Showcase 컴포넌트 컴파일 성공 식별자 */
  componentSuccesses: Set<string>;
  /** Showcase 컴포넌트 컴파일 오류 식별자 */
  componentCompileErrors: Set<string>;
  /** Showcase 컴포넌트 예기치 않은 bailout 식별자 */
  componentUnexpectedBailouts: Set<string>;
  /** Showcase 확장 폼 어댑터 컴파일 성공 식별자 */
  localFormSuccesses: Set<string>;
  /** Showcase 확장 폼 어댑터 컴파일 오류 식별자 */
  localFormCompileErrors: Set<string>;
  /** Showcase 확장 폼 어댑터 예기치 않은 bailout 식별자 */
  localFormUnexpectedBailouts: Set<string>;
}

/** 계측 분류별 도달 모듈 저장소 */
interface ReachedBucketMap {
  /** 공통 UI 컴포넌트 */
  ui: Set<string>;
  /** 공통 폼 어댑터 */
  form: Set<string>;
  /** Showcase 컴포넌트 */
  components: Set<string>;
  /** Showcase 확장 폼 어댑터 */
  localForm: Set<string>;
}

/** 한 계측 분류의 식별자 저장소 묶음 */
interface CompilerBucketSets {
  /** 컴파일 성공 식별자 */
  successes: Set<string>;
  /** 컴파일 오류 식별자 */
  errors: Set<string>;
  /** 예기치 않은 bailout 식별자 */
  bailouts: Set<string>;
}

/** 계측 분류별 저장소 묶음 */
interface CompilerBucketMap {
  /** 공통 UI 컴포넌트 */
  ui: CompilerBucketSets;
  /** 공통 폼 어댑터 */
  form: CompilerBucketSets;
  /** Showcase 컴포넌트 */
  components: CompilerBucketSets;
  /** Showcase 확장 폼 어댑터 */
  localForm: CompilerBucketSets;
}

/** 한 계측 분류의 도달·성공·오류·bailout 보고 */
interface BucketReport {
  /** 클라이언트 번들 도달 식별자 */
  reached: string[];
  /** 도달 모듈 중 컴파일 성공 식별자 */
  successes: string[];
  /** 성공했지만 클라이언트에 도달하지 않은 식별자 */
  unreached: string[];
  /** 컴파일 성공 수 */
  CompileSuccess: number;
  /** 컴파일 오류 수 */
  CompileError: number;
  /** 예기치 않은 bailout 수 */
  unexpectedBailout: number;
  /** 컴파일 오류 식별자 */
  compileErrors: string[];
  /** 예기치 않은 bailout 식별자 */
  unexpectedBailouts: string[];
}

/** Compiler 계측 보고 */
interface CompilerReport {
  /** 서버 어댑터 종류 */
  adapter: 'nitro';
  /** 전체 뷰 컴파일 성공 수 */
  CompileSuccess: number;
  /** 전체 컴파일 오류 수 */
  CompileError: number;
  /** 전체 예기치 않은 bailout 수 */
  unexpectedBailout: number;
  /** Compiler 런타임 모듈 이름 */
  compilerRuntime: 'react/compiler-runtime';
  /** 컴파일 성공 뷰 목록 */
  views: string[];
  /** 전체 컴파일 오류 목록 */
  compileErrors: string[];
  /** 전체 예기치 않은 bailout 목록 */
  unexpectedBailouts: string[];
  /** 공통 UI 보고 */
  ui: BucketReport;
  /** 공통 폼 보고 */
  form: BucketReport;
  /** Showcase 컴포넌트 보고 */
  components: BucketReport;
  /** Showcase 확장 폼 보고 */
  localForm: BucketReport;
}

/**
 * @description Showcase Compiler 계측 결과 저장소 생성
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
  componentSuccesses: new Set<string>(),
  componentCompileErrors: new Set<string>(),
  componentUnexpectedBailouts: new Set<string>(),
  localFormSuccesses: new Set<string>(),
  localFormCompileErrors: new Set<string>(),
  localFormUnexpectedBailouts: new Set<string>(),
});

/**
 * @description 대시 구분 상대 경로를 저장소 정규 경로로 변환
 * @param pathname - 앱 루트 기준 상대 경로
 * @returns 저장소 상대 정규 경로
 * @throws 없음
 */
const appKey = (pathname: string): string => `apps/showcase/src/${pathname.split(sep).join('/')}`;

/**
 * @description 공통 UI·Showcase 컴포넌트·폼 어댑터 소스의 보고 식별자 계산
 * @param filename - Babel이 보고한 절대 파일 경로
 * @returns 계측 대상 식별자, 대상이 아니면 미지정
 * @throws 없음
 */
const identifySource = (filename: string | null | undefined): SourceIdentity | undefined => {
  if (!filename || filename.includes('?') || !filename.endsWith('.tsx')) return undefined;
  const uiRelative = relative(UI_ROOT, filename);
  if (!uiRelative.startsWith('..') && !uiRelative.startsWith(sep)) {
    const [top, ...remainingPath] = uiRelative.split(sep);
    if (remainingPath.length === 0 || (top !== 'components' && top !== 'form')) return undefined;
    return { key: `packages/ui/src/${[top, ...remainingPath].join('/')}`, bucket: top === 'form' ? 'form' : 'ui' };
  }
  const appRelative = relative(APP_ROOT, filename);
  if (appRelative.startsWith('..') || appRelative.startsWith(sep)) return undefined;
  const [top, second, ...remainingPath] = appRelative.split(sep);
  if (top === 'components' && second) return { key: appKey(appRelative), bucket: 'components' };
  if (top === 'lib' && second === 'form' && remainingPath.length > 0) {
    return { key: appKey(appRelative), bucket: 'localForm' };
  }
  return undefined;
};

/**
 * @description Babel Compiler 로거가 기록하는 파일·이벤트 계측
 * @param collector - 계측 결과 저장소
 * @param filename - Babel이 보고한 절대 파일 경로
 * @param event - Compiler 이벤트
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
    const sourceBucketMap = {
      ui: {
        successes: collector.uiSuccesses,
        errors: collector.uiCompileErrors,
        bailouts: collector.uiUnexpectedBailouts,
      },
      form: {
        successes: collector.formSuccesses,
        errors: collector.formCompileErrors,
        bailouts: collector.formUnexpectedBailouts,
      },
      components: {
        successes: collector.componentSuccesses,
        errors: collector.componentCompileErrors,
        bailouts: collector.componentUnexpectedBailouts,
      },
      localForm: {
        successes: collector.localFormSuccesses,
        errors: collector.localFormCompileErrors,
        bailouts: collector.localFormUnexpectedBailouts,
      },
    } satisfies CompilerBucketMap;
    const { successes, errors, bailouts } = sourceBucketMap[shared.bucket];
    if (event.kind === 'CompileSuccess') successes.add(shared.key);
    if (event.kind === 'CompileError' || event.kind === 'PipelineError') errors.add(location);
    if (event.kind === 'CompileSkip') bailouts.add(`${location}:${event.reason}`);
  }
  const file = filename?.split('/src/').at(-1);
  if (!file) return;
  const location = `${file}:${line}`;
  if (event.kind === 'CompileSuccess' && file.endsWith('/-view.tsx')) {
    collector.viewSuccesses.add(file);
  }
  if (event.kind === 'CompileError' || event.kind === 'PipelineError') collector.compileErrors.add(location);
  if (event.kind === 'CompileSkip' && file.endsWith('/-view.tsx')) {
    collector.unexpectedBailouts.add(`${location}:${event.reason}`);
  }
};

/**
 * @description 한 계측 분류의 도달·성공·오류·bailout 보고 생성
 * @param successes - 컴파일 성공 식별자
 * @param reached - 클라이언트 도달 식별자
 * @param errors - 컴파일 오류 식별자
 * @param bailouts - 예기치 않은 bailout 식별자
 * @returns 계측 분류 보고
 * @throws 없음
 */
const buildBucketReport = (
  successes: Set<string>,
  reached: Set<string>,
  errors: Set<string>,
  bailouts: Set<string>,
): BucketReport => ({
  reached: [...reached].sort(),
  successes: [...successes].filter((sourceKey) => reached.has(sourceKey)).sort(),
  unreached: [...successes].filter((sourceKey) => !reached.has(sourceKey)).sort(),
  CompileSuccess: successes.size,
  CompileError: errors.size,
  unexpectedBailout: bailouts.size,
  compileErrors: [...errors].sort(),
  unexpectedBailouts: [...bailouts].sort(),
});

/**
 * @description Showcase 클라이언트 결과의 Compiler 런타임과 소스 컴파일 증거 게이트
 * @param collector - 계측 결과 저장소
 * @returns 클라이언트 빌드에서만 실행되는 Compiler 게이트 플러그인
 * @throws 없음
 */
const createCompilerGate = (collector: CompilerCollector): Plugin => ({
  name: 'showcase:compiler-runtime-gate',
  apply: 'build',
  applyToEnvironment: (environment) => environment.name === 'client',
  /** @description 클라이언트 번들의 React Compiler 런타임 포함 검증 */
  generateBundle: (_output, bundle) => {
    const reachedBucketMap: ReachedBucketMap = {
      ui: new Set<string>(),
      form: new Set<string>(),
      components: new Set<string>(),
      localForm: new Set<string>(),
    };
    let hasRuntime = false;
    for (const artifact of Object.values(bundle)) {
      if (artifact.type !== 'chunk') continue;
      for (const moduleId of artifact.moduleIds) {
        if (moduleId.endsWith('/react/compiler-runtime.js')) hasRuntime = true;
        const identity = identifySource(moduleId);
        if (identity) reachedBucketMap[identity.bucket].add(identity.key);
      }
    }
    if (!hasRuntime) throw new Error('React Compiler runtime missing from the Showcase client build');
    mkdirSync(OUTPUT_DIR, { recursive: true });
    const compilerReportObj: CompilerReport = {
      adapter: 'nitro',
      CompileSuccess: collector.viewSuccesses.size,
      CompileError: collector.compileErrors.size,
      unexpectedBailout: collector.unexpectedBailouts.size,
      compilerRuntime: 'react/compiler-runtime',
      views: [...collector.viewSuccesses].sort(),
      compileErrors: [...collector.compileErrors].sort(),
      unexpectedBailouts: [...collector.unexpectedBailouts].sort(),
      ui: buildBucketReport(
        collector.uiSuccesses,
        reachedBucketMap.ui,
        collector.uiCompileErrors,
        collector.uiUnexpectedBailouts,
      ),
      form: buildBucketReport(
        collector.formSuccesses,
        reachedBucketMap.form,
        collector.formCompileErrors,
        collector.formUnexpectedBailouts,
      ),
      components: buildBucketReport(
        collector.componentSuccesses,
        reachedBucketMap.components,
        collector.componentCompileErrors,
        collector.componentUnexpectedBailouts,
      ),
      localForm: buildBucketReport(
        collector.localFormSuccesses,
        reachedBucketMap.localForm,
        collector.localFormCompileErrors,
        collector.localFormUnexpectedBailouts,
      ),
    };
    writeFileSync(resolve(OUTPUT_DIR, 'compiler-report.json'), `${JSON.stringify(compilerReportObj, null, 2)}\n`);
  },
});

export default defineConfig(({ command }) => {
  const collector = createCompilerCollector();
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
            logger: {
              /** @description Showcase 뷰의 Compiler 컴파일과 bailout 집계 */
              logEvent: (filename, event) => {
                recordCompilerEvent(collector, filename, event);
              },
            },
          }),
        ],
      }),
      react(),
      createCompilerGate(collector),
    ],
  };
});
