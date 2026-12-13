/**
 * 파일명: tools/compiler-check.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 실제 프로덕션 빌드의 React Compiler 계측 결과 판정
 */

import { readFile } from 'node:fs/promises';

const path = new URL('../dist/prod/compiler-report.json', import.meta.url);
const report = JSON.parse(await readFile(path, 'utf8'));
const expectedViews = [
  'routes/-view.tsx',
  'routes/sample/-view.tsx',
  'routes/sample/dashboard/-view.tsx',
  'routes/sample/crud/-view.tsx',
  'routes/sample/form/-view.tsx',
  'routes/sample/admin/-view.tsx',
  'routes/sample/portfolio/-view.tsx',
  'routes/portfolio/-view.tsx',
  'routes/component/-view.tsx',
];

/**
 * @description 도달·컴파일 성공 집합이 동일하고 중복이 없는지 판정
 * @param bucket - 계측 분류 보고
 * @param options - 비어 있지 않은 도달 집합 요구 여부
 * @returns 집합 계약 충족 여부
 * @throws 없음
 */
const exactSuccessSet = (bucket, { requireReached, expected = 0 }) => {
  if (!bucket || !Array.isArray(bucket.reached) || !Array.isArray(bucket.successes)) return false;
  if (!Array.isArray(bucket.unreached) || bucket.unreached.length !== 0) return false;
  if (requireReached && bucket.reached.length === 0) return false;
  if (expected > 0 && bucket.reached.length !== expected) return false;
  const reached = new Set(bucket.reached);
  const successes = new Set(bucket.successes);
  return (
    reached.size === bucket.reached.length &&
    successes.size === bucket.successes.length &&
    reached.size === successes.size &&
    reached.size === bucket.successes.length &&
    [...reached].every((key) => successes.has(key)) &&
    bucket.CompileSuccess === bucket.reached.length &&
    bucket.CompileError === 0 &&
    bucket.unexpectedBailout === 0
  );
};

const pass =
  report.CompileSuccess > 0 &&
  report.CompileError === 0 &&
  report.unexpectedBailout === 0 &&
  report.views.length === expectedViews.length &&
  new Set(report.views).size === expectedViews.length &&
  expectedViews.every((view) => report.views.includes(view)) &&
  report.compilerRuntime === 'react/compiler-runtime' &&
  exactSuccessSet(report.ui, { requireReached: true }) &&
  exactSuccessSet(report.form, { requireReached: true }) &&
  exactSuccessSet(report.components, { requireReached: true }) &&
  exactSuccessSet(report.localForm, { requireReached: true, expected: 6 });

console.log(JSON.stringify({ status: pass ? 'PASS' : 'FAIL', ...report }, null, 2));
if (!pass) process.exitCode = 1;
