/**
 * 파일명: tests/form/formTypes.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-22
 * 설명: 공용 폼 팩토리의 필드 이름·값 종류·확장 경계 타입 실패 검증
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const frontendRoot = resolve(appRoot, '../..');
const tsgoScript = join(appRoot, 'node_modules/@myweb/web-tsgo/tsgo.mjs');

/** @description 하위 타입 프로브 tsconfig 생성 */
function writeProbeConfig(tempDir: string): string {
  const frontendFromTemp = relative(tempDir, frontendRoot);
  const appFromTemp = relative(tempDir, appRoot);
  const configPath = join(tempDir, 'tsconfig.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      extends: join(appRoot, 'tsconfig.json'),
      compilerOptions: {
        types: [],
        paths: {
          react: [`${appFromTemp}/node_modules/@types/react/index.d.ts`],
          'react/jsx-runtime': [`${appFromTemp}/node_modules/@types/react/jsx-runtime.d.ts`],
          'react/*': [`${appFromTemp}/node_modules/@types/react/*`],
          '@myweb/ui/form': [`${frontendFromTemp}/packages/ui/src/form/useAppForm.ts`],
          '@myweb/ui/*': [`${frontendFromTemp}/packages/ui/src/*`],
          '@/*': [`${appFromTemp}/src/*`],
        },
        noUnusedLocals: false,
        noUnusedParameters: false,
      },
      include: [join(tempDir, 'probe-*.tsx')],
    }),
  );
  return configPath;
}

/** @description 타입 프로브 진단 문자열 수집 */
function runProbeTypecheck(configPath: string): string {
  try {
    execFileSync(process.execPath, [tsgoScript, '--noEmit', '-p', configPath], {
      cwd: appRoot,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return '';
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string };
    return `${failure.stdout ?? ''}\n${failure.stderr ?? ''}`;
  }
}

test('rejects wrong field kinds, unknown fields and Showcase-only adapters while keeping valid base forms', () => {
  const tempDir = mkdtempSync(join(homedir(), '.cache', 'myweb-form-types-'));
  try {
    const configPath = writeProbeConfig(tempDir);
    writeFileSync(
      join(tempDir, 'probe-field-kind.tsx'),
      `import { useFieldContext } from '@myweb/ui/form';
const FieldKindProbe = (): null => {
  const field = useFieldContext<string>();
  const mismatchedValue: boolean = field.state.value;
  void mismatchedValue;
  return null;
};
export { FieldKindProbe };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-unknown-field.tsx'),
      `import { useAppForm } from '@myweb/ui/form';
const form = useAppForm({ defaultValues: { nickname: '' } });
const UnknownFieldProbe = () => <form.AppField name="missingField">{() => null}</form.AppField>;
export { UnknownFieldProbe };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-showcase-adapter.tsx'),
      `import { useAppForm } from '@myweb/ui/form';
const form = useAppForm({ defaultValues: { date: '' } });
const BaseFactoryBoundaryProbe = () => (
  <form.AppField name="date">
    {(field) => <field.DateInput id="probe-date" label="날짜" />}
  </form.AppField>
);
export { BaseFactoryBoundaryProbe };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-get-field-error-typo.tsx'),
      `import { getFieldError, useAppForm } from '@myweb/ui/form';
const form = useAppForm({
  defaultValues: { nickname: '' },
  onSubmitInvalid: ({ formApi }) => {
    getFieldError(formApi, 'unknownField');
  },
});
void form;
`,
    );
    writeFileSync(
      join(tempDir, 'probe-get-field-error-ref.tsx'),
      `import { useRef } from 'react';
import { useAppForm } from '@myweb/ui/form';
const form = useAppForm({ defaultValues: { role: 'normal' } });
const BadRefProbe = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <form.AppForm>
      <form.AppField name="role">
        {(field) => (
          <field.Select
            id="probe-role"
            ref={inputRef}
            label="역할"
            options={[{ value: 'normal', label: '일반' }]}
          />
        )}
      </form.AppField>
    </form.AppForm>
  );
};
export { BadRefProbe };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-get-field-error-valid.tsx'),
      `import { getFieldError, useAppForm } from '@myweb/ui/form';
const form = useAppForm({
  defaultValues: { nickname: '' },
  onSubmitInvalid: ({ formApi }) => {
    const message = getFieldError(formApi, 'nickname');
    void message;
  },
});
void form;
`,
    );
    writeFileSync(
      join(tempDir, 'probe-valid.tsx'),
      `import { focusInvalidField, useAppForm } from '@myweb/ui/form';
const form = useAppForm({
  defaultValues: { nickname: '' },
  onSubmitInvalid: () => focusInvalidField('probe-valid-form'),
});
const ValidProbe = () => (
  <form.AppForm>
    <form id="probe-valid-form" noValidate onSubmit={() => undefined}>
      <form.AppField name="nickname">{(field) => <field.Input id="probe-nickname" label="이름" />}</form.AppField>
      <form.SubmitButton label="저장" />
    </form>
  </form.AppForm>
);
export { ValidProbe };
`,
    );

    const diagnostics = runProbeTypecheck(configPath);
    expect(diagnostics).toMatch(/probe-field-kind\.tsx\(\d+,\d+\): error TS2322/);
    expect(diagnostics).toMatch(/probe-unknown-field\.tsx\(\d+,\d+\): error TS2322/);
    expect(diagnostics).toMatch(/probe-showcase-adapter\.tsx\(\d+,\d+\): error TS2339/);
    expect(diagnostics).toMatch(/probe-get-field-error-typo\.tsx\(\d+,\d+\): error TS2345/);
    expect(diagnostics).toMatch(/probe-get-field-error-ref\.tsx\(\d+,\d+\): error TS2322/);
    expect(diagnostics).not.toMatch(/probe-get-field-error-valid\.tsx\(\d+,\d+\): error/);
    expect(diagnostics).not.toMatch(/probe-valid\.tsx\(\d+,\d+\): error/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
