/**
 * 파일명: tools/compiler-check.test.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 실제 파일 트리와 독립적으로 수집한 기준 및 추가·누락·대체·중복 경로 검증
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import additions from '../additional-pages.json' with { type: 'json' };
import { compilerIssue, inventory } from './compiler-check.mjs';

/** @description 승인 목록이 아닌 실제 페이지 파일에서 컴파일 성공 입력 구성 */
const reportFor = (files) => {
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
    localForm: bucket('localForm', 6),
  };
};

for (const app of ['web', 'showcase']) {
  const { files, manifest } = inventory(app);
  const report = reportFor(files);
  const approved = additions[app];
  const extra = '_protected/dashboard/example-page';
  const added = [...files, ...['index.tsx', '-loader.ts', '-view.tsx'].map((leaf) => `${extra}/${leaf}`)];
  const registered = `${manifest}\nimport { Route as ExtraRouteImport } from './routes/${extra}/index'\n`;
  const extended = reportFor(added);
  test(`${app} real inventory and a manually registered page`, () => {
    assert.equal(compilerIssue(app, approved, files, manifest, report), undefined);
    assert.equal(compilerIssue(app, undefined, files, manifest, report).source, 'additional-pages.json');
    assert.equal(compilerIssue(app, ['../wrong'], files, manifest, report).source, 'additional-pages.json');
    assert.equal(compilerIssue(app, [...approved, 'other-page'], added, registered, extended).source, 'triplets');
    const wrongView = { ...extended, views: [...report.views, 'routes/other-page/-view.tsx'] };
    assert.equal(compilerIssue(app, [...approved, extra], added, registered, wrongView).source, 'views');
    assert.equal(compilerIssue(app, [...approved, extra], added, registered, extended), undefined);
    assert.equal(compilerIssue(app, approved, added, registered, extended).source, 'triplets');
    assert.ok(compilerIssue(app, [...approved, extra, extra], added, registered, extended).duplicateExpected.length);
    assert.deepEqual(compilerIssue(app, [...approved, extra], added, registered, report).missing, [
      `routes/${extra}/-view.tsx`,
    ]);
    assert.deepEqual(compilerIssue(app, [...approved, extra], added, manifest, extended).missing, [
      `routes/${extra}/index`,
    ]);
    assert.equal(compilerIssue(app, [...approved, extra], added.slice(0, -1), registered, extended).source, 'triplets');
    assert.ok(compilerIssue(app, approved, [...files, 'unapproved.tsx'], manifest, report));
    assert.equal(compilerIssue(app, approved, files, manifest + manifest, report).source, 'routeTree.gen.ts');
  });
  test(`${app} rejects a matching count with missing, duplicate or substituted base views`, () => {
    const invalid = (delta) => assert.ok(compilerIssue(app, approved, files, manifest, { ...report, ...delta }));
    invalid({ views: [], CompileSuccess: 0 });
    invalid({ views: report.views.slice(1) });
    invalid({ views: [...report.views.slice(1), report.views[1]] });
    const replacement = compilerIssue(app, approved, files, manifest, {
      ...report,
      views: [...report.views.slice(1), 'routes/unapproved/-view.tsx'],
    });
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
    assert.ok(compilerIssue(app, approved, removed, withoutRoot, reportFor(removed)));
  });
}
