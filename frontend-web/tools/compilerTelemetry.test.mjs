/**
 * 파일명: tools/compilerTelemetry.test.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Compiler 이벤트 분류, 클라이언트 번들 대조와 보고서 내용 검증
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { createCompilerTelemetry } from './compilerTelemetry.ts';

const root = resolve(import.meta.dirname, '..');
const button = join(root, 'packages/ui/src/components/Button.tsx');
const nested = join(root, 'apps/showcase/src/components/controls/RadioButton.tsx');
const unused = join(root, 'packages/ui/src/components/Unused.tsx');
const adapter = join(root, 'packages/ui/src/form/FormInput.tsx');
const view = join(root, 'apps/showcase/src/routes/sample/-view.tsx');
const layout = join(root, 'apps/showcase/src/routes/__root.tsx');
const runtime = join(root, 'node_modules/react/compiler-runtime.js');

let outputDir;
let telemetry;

beforeEach(() => {
  outputDir = mkdtempSync(join(tmpdir(), 'compiler-telemetry-'));
  telemetry = createCompilerTelemetry({
    outputDir: join(outputDir, 'dist/prod'),
    sourceFolders: {
      ui: 'packages/ui/src/components',
      form: 'packages/ui/src/form',
      components: 'apps/showcase/src/components',
    },
  });
});

afterEach(() => rmSync(outputDir, { recursive: true, force: true }));

const log = (filename, kind, line, reason) =>
  telemetry.logger.logEvent(filename, { kind, reason, fnLoc: line ? { start: { line } } : null });
const writeReport = (...moduleIds) => {
  telemetry.plugin.generateBundle({}, { 'app.js': { moduleIds: [runtime, ...moduleIds] }, 'app.css': {} });
  return JSON.parse(readFileSync(join(outputDir, 'dist/prod/compiler-report.json'), 'utf8'));
};

test('separates compiled files that reached the client from the ones that did not', () => {
  for (const file of [button, nested, unused, adapter, view, layout]) log(file, 'CompileSuccess', 3);
  const report = writeReport(button, nested, adapter, view, layout, `${unused}?raw`);
  assert.deepEqual(report.views, ['routes/sample/-view.tsx']);
  assert.equal(report.CompileSuccess, 1);
  assert.equal(report.compilerRuntime, 'react/compiler-runtime');
  assert.deepEqual(report.ui.reached, ['packages/ui/src/components/Button.tsx']);
  assert.deepEqual(report.ui.successes, report.ui.reached);
  assert.deepEqual(report.ui.unreached, ['packages/ui/src/components/Unused.tsx']);
  assert.deepEqual(report.form.successes, ['packages/ui/src/form/FormInput.tsx']);
  assert.deepEqual(report.components.successes, ['apps/showcase/src/components/controls/RadioButton.tsx']);
});

test('a reached file that never compiled stays out of the successes', () => {
  const { ui } = writeReport(button);
  assert.deepEqual(ui.reached, ['packages/ui/src/components/Button.tsx']);
  assert.deepEqual(ui.successes, []);
});

test('reports errors of every source file, but skipped functions only for views and tracked folders', () => {
  log(view, 'CompileSkip', 9, 'hooks');
  log(layout, 'CompileSkip', 9, 'hooks');
  log(layout, 'PipelineError', 12);
  log(button, 'CompileError', 7);
  log(adapter, 'CompileSkip', undefined, 'directive');
  log(null, 'CompileError', 1);
  log('/virtual/module.tsx', 'CompileError', 1);
  const report = writeReport();
  assert.deepEqual(report.unexpectedBailouts, ['routes/sample/-view.tsx:9:hooks']);
  assert.deepEqual(report.compileErrors, ['components/Button.tsx:7', 'routes/__root.tsx:12']);
  assert.equal(report.CompileError, 2);
  assert.deepEqual(report.ui.compileErrors, ['packages/ui/src/components/Button.tsx:7']);
  assert.deepEqual(report.form.unexpectedBailouts, ['packages/ui/src/form/FormInput.tsx:0:directive']);
});

test('fails the build when the compiler runtime is missing and skips the server build', () => {
  assert.throws(() => telemetry.plugin.generateBundle({}, { 'app.js': { moduleIds: [button] } }), /runtime missing/);
  assert.equal(telemetry.plugin.applyToEnvironment({ name: 'client' }), true);
  assert.equal(telemetry.plugin.applyToEnvironment({ name: 'ssr' }), false);
});
