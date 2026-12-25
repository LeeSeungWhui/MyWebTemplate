/**
 * 파일명: tools/compilerTelemetry.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 두 앱의 빌드가 React Compiler 결과와 번들에 도달한 소스를 기록하는 Vite 플러그인
 * 기록한 dist/prod/compiler-report.json은 compiler-check.mjs가 승인 목록과 비교한다.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const VIEW_FILE = '/-view.tsx';
const COMPILER_RUNTIME = 'react/compiler-runtime';
const WORKSPACE_ROOT = dirname(import.meta.dirname);

/** 컴파일 성공·오류·건너뜀 이벤트 */
interface CompilerEvent {
  /** 이벤트 종류 */
  kind: string;
  /** 이벤트가 가리키는 함수 위치 */
  fnLoc?: { start: { line: number } } | null;
  /** 건너뛴 이유 */
  reason?: string | null;
}

/** 이름별 클라이언트 번들 산출물. 청크만 모듈의 절대 경로를 가짐 */
interface ClientBundle {
  [fileName: string]: { moduleIds?: readonly string[] };
}

/** 한 묶음의 계측 결과 */
interface CompilerRecord {
  /** 컴파일 성공 파일 */
  successes: Set<string>;
  /** 컴파일 오류 위치 */
  errors: Set<string>;
  /** 예기치 않게 건너뛴 위치와 이유 */
  bailouts: Set<string>;
}

/** 계측할 앱의 위치 */
interface CompilerTelemetryOptions {
  /** 묶음 이름별로 번들 도달까지 확인할 폴더. frontend-web 기준 상대 경로 */
  sourceFolders: { readonly [bucketName: string]: string };
  /** 보고서를 쓸 폴더의 절대 경로 */
  outputDir: string;
}

/** 앱의 Vite 설정에 넘길 계측 도구 */
interface CompilerTelemetry {
  /** React Compiler 로거 */
  logger: { logEvent: (filename: string | null, event: CompilerEvent) => void };
  /** 클라이언트 번들에서만 보고서를 쓰는 플러그인 */
  plugin: {
    name: string;
    apply: 'build';
    applyToEnvironment: (environment: { name: string }) => boolean;
    generateBundle: (options: unknown, bundle: ClientBundle) => void;
  };
}

/** @description 비어 있는 계측 결과 */
const createRecord = (): CompilerRecord => ({ successes: new Set(), errors: new Set(), bailouts: new Set() });

/** @description 이벤트 한 건을 성공 파일이나 실패 위치로 기록 */
const recordEvent = (record: CompilerRecord, file: string, event: CompilerEvent): void => {
  const location = `${file}:${event.fnLoc?.start.line ?? 0}`;
  if (event.kind === 'CompileSuccess') record.successes.add(file);
  if (event.kind === 'CompileError' || event.kind === 'PipelineError') record.errors.add(location);
  if (event.kind === 'CompileSkip') record.bailouts.add(`${location}:${event.reason}`);
};

/** @description 계측 결과의 개수와 정렬한 실패 목록 */
const summarize = ({ successes, errors, bailouts }: CompilerRecord) => ({
  CompileSuccess: successes.size,
  CompileError: errors.size,
  unexpectedBailout: bailouts.size,
  compileErrors: [...errors].sort(),
  unexpectedBailouts: [...bailouts].sort(),
});

/**
 * @description 클라이언트 번들에 든 모듈의 절대 경로 수집
 * @param bundle - Rolldown이 만든 클라이언트 산출물
 * @returns 중복 없는 모듈 경로
 * @throws React Compiler 런타임이 번들에 없으면 오류
 */
const readClientModules = (bundle: ClientBundle): Set<string> => {
  const moduleIdList = Object.values(bundle).flatMap(({ moduleIds = [] }) => moduleIds);
  if (!moduleIdList.some((moduleId) => moduleId.endsWith(`/${COMPILER_RUNTIME}.js`)))
    throw new Error('React Compiler runtime missing from the client build');
  return new Set(moduleIdList);
};

/**
 * @description 한 빌드의 Compiler 이벤트를 모으고 클라이언트 번들과 대조하는 도구 생성
 * @param options - 계측할 폴더와 보고서 위치
 * @returns Compiler 로거와 보고서를 쓰는 플러그인
 * @throws 없음
 */
const createCompilerTelemetry = ({ sourceFolders, outputDir }: CompilerTelemetryOptions): CompilerTelemetry => {
  const viewRecord = createRecord();
  const bucketMap = new Map(
    Object.entries(sourceFolders).map(([name, folder]) => [name, { folder, ...createRecord() }]),
  );

  /** @description 계측 폴더에 든 컴포넌트의 묶음과 frontend-web 기준 경로 */
  const identify = (filename: string) => {
    if (!filename.endsWith('.tsx')) return undefined;
    const file = relative(WORKSPACE_ROOT, filename).split(sep).join('/');
    const bucket = [...bucketMap].find(([, { folder }]) => file.startsWith(`${folder}/`));
    return bucket && { name: bucket[0], record: bucket[1], file };
  };

  return {
    logger: {
      logEvent: (filename, event) => {
        if (!filename) return;
        const source = identify(filename);
        if (source) recordEvent(source.record, source.file, event);
        const sourceIndex = filename.lastIndexOf('/src/');
        if (sourceIndex < 0) return;
        const file = filename.slice(sourceIndex + '/src/'.length);
        // 화면은 모든 이벤트를, 나머지 파일은 오류만 앱 전체 결과에 넣는다.
        if (file.endsWith(VIEW_FILE) || event.kind === 'CompileError' || event.kind === 'PipelineError')
          recordEvent(viewRecord, file, event);
      },
    },
    plugin: {
      name: 'myweb:compiler-telemetry',
      apply: 'build',
      applyToEnvironment: (environment) => environment.name === 'client',
      generateBundle: (_options, bundle) => {
        const reachedMap = new Map([...bucketMap.keys()].map((name) => [name, new Set<string>()]));
        for (const moduleId of readClientModules(bundle)) {
          const source = identify(moduleId);
          if (source) reachedMap.get(source.name)?.add(source.file);
        }
        const buckets = [...bucketMap].map(([name, record]) => {
          const reached = reachedMap.get(name) ?? new Set<string>();
          const successes = [...record.successes].sort();
          const bucketReport = {
            ...summarize(record),
            reached: [...reached].sort(),
            successes: successes.filter((file) => reached.has(file)),
            unreached: successes.filter((file) => !reached.has(file)),
          };
          return [name, bucketReport];
        });
        const report = {
          ...summarize(viewRecord),
          compilerRuntime: COMPILER_RUNTIME,
          views: [...viewRecord.successes].sort(),
          ...Object.fromEntries(buckets),
        };
        mkdirSync(outputDir, { recursive: true });
        writeFileSync(join(outputDir, 'compiler-report.json'), `${JSON.stringify(report, null, 2)}\n`);
      },
    },
  };
};

export { createCompilerTelemetry };
