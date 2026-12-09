/**
 * 파일명: tools/compiler-check.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 실제 프로덕션 빌드의 React Compiler 계측 결과 판정
 */

import { readFile } from 'node:fs/promises';

const path = new URL('../dist/prod/compiler-report.json', import.meta.url);
const report = JSON.parse(await readFile(path, 'utf8'));
const expectedViews = [
  'routes/-view.tsx:HomeView',
  'routes/sample/-view.tsx:SampleView',
  'routes/sample/dashboard/-view.tsx:DashboardView',
  'routes/sample/crud/-view.tsx:CrudView',
  'routes/sample/form/-view.tsx:FormView',
  'routes/sample/admin/-view.tsx:AdminView',
  'routes/sample/portfolio/-view.tsx:SamplePortfolioView',
  'routes/portfolio/-view.tsx:PortfolioView',
  'routes/component/-view.tsx:CatalogView',
];
const { ui } = report;
const uiSuccesses = new Set(ui?.successes);
const pass =
  report.CompileSuccess > 0 &&
  report.CompileError === 0 &&
  report.unexpectedBailout === 0 &&
  report.views.length === expectedViews.length &&
  expectedViews.every((view) => report.views.includes(view)) &&
  report.compilerRuntime === 'react/compiler-runtime' &&
  ui?.reached.length > 0 &&
  ui.CompileSuccess === ui.reached.length &&
  ui.successes.length === ui.reached.length &&
  uiSuccesses.size === ui.reached.length &&
  new Set(ui.reached).size === ui.reached.length &&
  ui.reached.every((file) => uiSuccesses.has(file)) &&
  ui.CompileError === 0 &&
  ui.unexpectedBailout === 0;

console.log(JSON.stringify({ status: pass ? 'PASS' : 'FAIL', ...report }, null, 2));
if (!pass) process.exitCode = 1;
