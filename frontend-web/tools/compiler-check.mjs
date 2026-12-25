/**
 * 파일명: tools/compiler-check.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 승인 페이지와 3파일·라우트 트리·React Compiler 성공 경로 집합 비교
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import additions from '../additional-pages.json' with { type: 'json' };

const baseline = {
  web: [
    '',
    'login',
    'signup',
    'forgot-password',
    'reset-password',
    '_protected/dashboard',
    '_protected/dashboard/settings',
    '_protected/dashboard/tasks',
  ],
  showcase: [
    '',
    'sample',
    'sample/dashboard',
    'sample/crud',
    'sample/form',
    'sample/admin',
    'sample/portfolio',
    'portfolio',
    'component',
  ],
};
const triplet = ['index.tsx', '-loader.ts', '-view.tsx'];
const pageFile = (page, name) => (page ? `routes/${page}/${name}` : `routes/${name}`);

/** @description 일치하지 않는 집합만 출처와 누락·초과·중복 경로를 포함해 보고 */
const compareIdentities = (source, expected, actual) => {
  if (!Array.isArray(expected) || !expected.length || !Array.isArray(actual)) {
    return { source, reason: 'Missing or empty identity inventory' };
  }
  const approved = new Set(expected);
  const observed = new Set(actual);
  const missing = expected.filter((name) => !observed.has(name));
  const unexpected = actual.filter((name) => !approved.has(name));
  const duplicates = (names) => names.filter((name, index) => names.indexOf(name) !== index);
  if (missing.length || unexpected.length || approved.size !== expected.length || observed.size !== actual.length) {
    return {
      source,
      missing,
      unexpected,
      duplicateExpected: duplicates(expected),
      duplicateActual: duplicates(actual),
    };
  }
  if (expected.some((name) => typeof name !== 'string' || !name)) return { source, reason: 'Invalid identity' };
};

/** @description 오류나 예상 밖 중단이 없는 전체 성공 수 검증 */
const compiled = (report, count) =>
  report?.CompileSuccess === count &&
  report.CompileError === 0 &&
  report.unexpectedBailout === 0 &&
  Array.isArray(report.compileErrors) &&
  !report.compileErrors.length &&
  Array.isArray(report.unexpectedBailouts) &&
  !report.unexpectedBailouts.length;

/** @description API·레이아웃·보조 파일을 제외한 사용자 페이지의 구성 파일 판정 */
const pageSource = (path) => {
  const parts = path.split('/');
  const leaf = parts.pop();
  if (parts[0] === 'api' || parts.some((part) => part.startsWith('-'))) return false;
  return (
    leaf === '-view.tsx' ||
    leaf === '-loader.ts' ||
    (!leaf.startsWith('-') && !/^(?:__root|route)(?:\.tsx?)?$/.test(leaf))
  );
};

/** @description 판정 실패 시 첫 불일치 지점과 원인 반환 */
const compilerIssue = (app, extra, { files, manifest, adapters }, report) => {
  if (
    !Array.isArray(extra) ||
    extra.some((page) => typeof page !== 'string' || !/^[\w$][\w$-]*(?:\/[\w$][\w$-]*)*$/.test(page))
  ) {
    return { source: 'additional-pages.json', reason: 'Expected an array of relative page directories' };
  }
  const pages = [...baseline[app], ...extra];
  const registered = Array.from(
    manifest.matchAll(/^import\s+\{\s*Route\s+as\s+\w+\s*\}\s+from\s+['"]\.\/routes\/([^'"]+)['"]/gm),
    (match) => match[1],
  )
    .filter(pageSource)
    .map((path) => `routes/${path}`);
  const sources = files
    .filter((path) => /\.tsx?$/.test(path) && !path.endsWith('.d.ts') && pageSource(path))
    .map((path) => `routes/${path}`);
  const issue =
    compareIdentities(
      'triplets',
      pages.flatMap((page) => triplet.map((leaf) => pageFile(page, leaf))),
      sources,
    ) ??
    compareIdentities(
      'routeTree.gen.ts',
      pages.map((page) => pageFile(page, 'index')),
      registered,
    ) ??
    compareIdentities(
      'views',
      pages.map((page) => pageFile(page, '-view.tsx')),
      report.views,
    );
  if (issue) return issue;
  if (!compiled(report, pages.length) || report.compilerRuntime !== 'react/compiler-runtime') {
    return { source: 'views', reason: 'Invalid runtime, success count, error or bailout', expectedCount: pages.length };
  }
  const buckets = app === 'showcase' ? ['ui', 'form', 'components', 'localForm'] : ['ui', 'form'];
  for (const source of buckets) {
    const bucket = report[source];
    // 앱 전용 폼 어댑터는 폴더의 모든 파일이 화면에 쓰여야 한다.
    const mismatch =
      (source === 'localForm' && compareIdentities(source, adapters, bucket?.reached)) ||
      compareIdentities(source, bucket?.reached, bucket?.successes);
    if (mismatch) return mismatch;
    const expectedCount = bucket.reached.length;
    if (!compiled(bucket, expectedCount) || !Array.isArray(bucket.unreached) || bucket.unreached.length) {
      return { source, reason: 'Invalid success count, unreached file, error or bailout', expectedCount };
    }
  }
};

/** @description 해당 앱의 화면 소스, 생성 라우트 트리와 전용 폼 어댑터 수집 */
const inventory = (app) => {
  const root = resolve(import.meta.dirname, '../apps', app);
  const routes = join(root, 'src/routes');
  const files = readdirSync(routes, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(routes.length + 1));
  const adapters =
    app === 'showcase'
      ? readdirSync(join(root, 'src/lib/form'), { recursive: true })
          .filter((name) => name.endsWith('.tsx'))
          .map((name) => `apps/showcase/src/lib/form/${name}`)
      : [];
  return { root, files, manifest: readFileSync(join(root, 'src/routeTree.gen.ts'), 'utf8'), adapters };
};

/** @description 빌드 보고서와 불일치 근거 출력, 계약 위반 시 실패 종료 */
const checkApp = (app) => {
  const sources = inventory(app);
  const report = JSON.parse(readFileSync(join(sources.root, 'dist/prod/compiler-report.json'), 'utf8'));
  const issue = compilerIssue(app, additions[app], sources, report);
  console.log(JSON.stringify({ ...report, status: issue ? 'FAIL' : 'PASS', issue }, null, 2));
  if (issue) process.exitCode = 1;
};

export { checkApp, compilerIssue, inventory };
