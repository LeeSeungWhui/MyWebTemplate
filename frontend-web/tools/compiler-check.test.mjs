/**
 * 파일명: tools/compiler-check.test.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 실제 파일 트리와 독립적으로 수집한 기준 및 추가·누락·대체·중복 경로 검증
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import additions from '../additional-pages.json' with { type: 'json' };
import { compilerIssue, inventory } from './compiler-check.mjs';

/** @description 승인 목록이 아닌 실제 페이지 파일에서 컴파일 성공 입력 구성 */
const reportFor = (files, adapters) => {
  const views = files.filter((path) => path.endsWith('-view.tsx')).map((path) => `routes/${path}`);
  const clean = { CompileError: 0, unexpectedBailout: 0, compileErrors: [], unexpectedBailouts: [] };
  const bucket = (prefix, count) => {
    const reached = Array.from({ length: count }, (_, index) => `${prefix}/${index}.tsx`);
    return { ...clean, CompileSuccess: count, reached, successes: reached.slice(), unreached: [] };
  };
  return {
    ...clean,
    views,
    CompileSuccess: views.length,
    compilerRuntime: 'react/compiler-runtime',
    ui: bucket('ui', 2),
    form: bucket('form', 1),
    components: bucket('components', 2),
    localForm: { ...bucket('localForm', adapters.length), reached: adapters, successes: adapters },
  };
};

for (const app of ['web', 'showcase']) {
  const { files, manifest, adapters } = inventory(app);
  const report = reportFor(files, adapters);
  const approved = additions[app];
  const extra = '_protected/dashboard/example-page';
  const added = [...files, ...['index.tsx', '-loader.ts', '-view.tsx'].map((leaf) => `${extra}/${leaf}`)];
  const registered = `${manifest}\nimport { Route as ExtraRouteImport } from './routes/${extra}/index'\n`;
  const extended = reportFor(added, adapters);
  test(`${app} real inventory and a manually registered page`, () => {
    assert.equal(compilerIssue(app, approved, { files, manifest, adapters }, report), undefined);
    assert.equal(compilerIssue(app, undefined, { files, manifest, adapters }, report).source, 'additional-pages.json');
    assert.equal(
      compilerIssue(app, ['../wrong'], { files, manifest, adapters }, report).source,
      'additional-pages.json',
    );
    assert.equal(
      compilerIssue(app, [...approved, 'other-page'], { files: added, manifest: registered, adapters }, extended)
        .source,
      'triplets',
    );
    const wrongView = { ...extended, views: [...report.views, 'routes/other-page/-view.tsx'] };
    assert.equal(
      compilerIssue(app, [...approved, extra], { files: added, manifest: registered, adapters }, wrongView).source,
      'views',
    );
    assert.equal(
      compilerIssue(app, [...approved, extra], { files: added, manifest: registered, adapters }, extended),
      undefined,
    );
    assert.equal(
      compilerIssue(app, approved, { files: added, manifest: registered, adapters }, extended).source,
      'triplets',
    );
    assert.ok(
      compilerIssue(app, [...approved, extra, extra], { files: added, manifest: registered, adapters }, extended)
        .duplicateExpected.length,
    );
    assert.deepEqual(
      compilerIssue(app, [...approved, extra], { files: added, manifest: registered, adapters }, report).missing,
      [`routes/${extra}/-view.tsx`],
    );
    assert.deepEqual(
      compilerIssue(app, [...approved, extra], { files: added, manifest: manifest, adapters }, extended).missing,
      [`routes/${extra}/index`],
    );
    assert.equal(
      compilerIssue(app, [...approved, extra], { files: added.slice(0, -1), manifest: registered, adapters }, extended)
        .source,
      'triplets',
    );
    assert.ok(
      compilerIssue(app, approved, { files: [...files, 'unapproved.tsx'], manifest: manifest, adapters }, report),
    );
    assert.equal(
      compilerIssue(app, approved, { files: files, manifest: manifest + manifest, adapters }, report).source,
      'routeTree.gen.ts',
    );
  });
  test(`${app} rejects a matching count with missing, duplicate or substituted base views`, () => {
    const invalid = (delta) =>
      assert.ok(compilerIssue(app, approved, { files, manifest, adapters }, { ...report, ...delta }));
    invalid({ views: [], CompileSuccess: 0 });
    invalid({ views: report.views.slice(1) });
    invalid({ views: [...report.views.slice(1), report.views[1]] });
    const replacement = compilerIssue(
      app,
      approved,
      { files, manifest, adapters },
      {
        ...report,
        views: [...report.views.slice(1), 'routes/unapproved/-view.tsx'],
      },
    );
    assert.equal(replacement.source, 'views');
    assert.deepEqual(replacement.missing, [report.views[0]]);
    assert.deepEqual(replacement.unexpected, ['routes/unapproved/-view.tsx']);
    invalid({ CompileSuccess: report.views.length + 1 });
    invalid({ CompileError: 1 });
    invalid({ unexpectedBailouts: [report.views[0]] });
    invalid({ form: { ...report.form, successes: [] } });
    invalid({ ui: { ...report.ui, unexpectedBailout: 1 } });
    const removed = files.filter((file) => file.includes('/'));
    const withoutRoot = manifest.replace(/^import .* from ['"]\.\/routes\/index['"]$/m, '');
    assert.ok(
      compilerIssue(app, approved, { files: removed, manifest: withoutRoot, adapters }, reportFor(removed, adapters)),
    );
  });
}

test('showcase requires every local form adapter in the client bundle', () => {
  const sources = inventory('showcase');
  assert.ok(sources.adapters.length);
  const report = reportFor(sources.files, sources.adapters.slice(1));
  const issue = compilerIssue('showcase', additions.showcase, sources, report);
  assert.equal(issue.source, 'localForm');
  assert.deepEqual(issue.missing, [sources.adapters[0]]);
});
