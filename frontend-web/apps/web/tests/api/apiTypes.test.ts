/**
 * 파일명: tests/api/apiTypes.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 파사드 호출자가 클라이언트 주입을 재정의하지 못하는 타입 계약 검증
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

/** @description API 타입 프로브 tsconfig 생성 */
function writeApiProbeConfig(tempDir: string): string {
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

/** @description API 타입 프로브 진단 문자열 수집 */
function runApiProbeTypecheck(configPath: string): string {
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

test('rejects caller-supplied client overrides on useGet and usePost while keeping valid calls', () => {
  const tempDir = mkdtempSync(join(homedir(), '.cache', 'myweb-api-types-'));
  try {
    const configPath = writeApiProbeConfig(tempDir);
    writeFileSync(
      join(tempDir, 'probe-use-get-client.tsx'),
      `import * as Api from '@/lib/api';
import { landingMembershipOptions } from '@/features/auth/sessionQuery';
const BadUseGet = () => Api.useGet(landingMembershipOptions, undefined, { client: null });
export { BadUseGet };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-use-post-client.tsx'),
      `import * as Api from '@/lib/api';
import { createForgotPasswordWebMutation } from '@/lib/api/client';
const useDemoPost = () => {
  const mutation = Api.usePost(createForgotPasswordWebMutation);
  void mutation.mutateAsync({ body: { email: 'draft@example.invalid' }, client: null });
};
export { useDemoPost };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-valid.tsx'),
      `import * as Api from '@/lib/api';
import { createForgotPasswordWebMutation } from '@/lib/api/client';
import { landingMembershipOptions } from '@/features/auth/sessionQuery';
const useValidCalls = () => {
  const membership = Api.useGet(landingMembershipOptions, undefined, { enabled: false });
  const mutation = Api.usePost(createForgotPasswordWebMutation, { showLoading: true });
  void membership.data;
  void mutation.mutateAsync({ body: { email: 'draft@example.invalid' } });
  return null;
};
export { useValidCalls };
`,
    );

    const blockedOptions = ['client', 'fetch', 'baseUrl', 'method', 'queryFn', 'queryKey'];
    for (const field of blockedOptions) {
      writeFileSync(
        join(tempDir, `probe-${field}.tsx`),
        `import * as Api from '@/lib/api';
import type { ApiRouteContext } from '@/lib/api/client';
import { listDataTemplatesApiV1DashboardGetOptions as list, deleteDataTemplateApiV1DashboardDataIdDeletePostMutation as remove } from '@/lib/api/generated/@tanstack/react-query.gen';
declare const context: ApiRouteContext;
const input = { query: { page: 2 }, ${field}: 'foreign' };
const mutationInput = { path: { dataId: 1 }, ${field}: 'foreign' };
void Api.loadData(context, list, input);
Api.useGet(list, input);
void Api.usePost(remove).mutateAsync(mutationInput);
`,
      );
    }
    writeFileSync(
      join(tempDir, 'probe-operation.tsx'),
      `import * as Api from '@/lib/api';
import { listDataTemplatesApiV1DashboardGetOptions as list, getDataTemplateDetailApiV1DashboardDataIdGetOptions as detail, createDataTemplateApiV1DashboardPostMutation as add, deleteDataTemplateApiV1DashboardDataIdDeletePostMutation as remove } from '@/lib/api/generated/@tanstack/react-query.gen';
const extra = { path: { dataId: 1 }, body: { title: 'draft' } };
const headers = { 'Idempotency-Key': 'key', Authorization: 'forbidden' };
Api.useGet(detail);
Api.useGet(list, { path: { dataId: 2 } });
void Api.usePost(remove).mutateAsync(extra);
void Api.usePost(remove).mutateAsync({ path: { dataId: 2 }, headers: { 'Idempotency-Key': 'key' } });
void Api.usePost(add).mutateAsync({ body: { title: '테스트', amount: 1, status: 'ready' }, headers });
`,
    );
    const diagnostics = runApiProbeTypecheck(configPath);
    for (const line of [5, 6, 7, 8, 9]) expect(diagnostics).toContain(`probe-operation.tsx(${line},`);
    for (const field of blockedOptions) {
      for (const line of [7, 8, 9]) expect(diagnostics).toContain(`probe-${field}.tsx(${line},`);
    }
    expect(diagnostics).toMatch(/probe-use-get-client\.tsx\(\d+,\d+\): error TS2322/);
    expect(diagnostics).toMatch(/probe-use-post-client\.tsx\(\d+,\d+\): error TS2322/);
    expect(diagnostics).not.toMatch(/probe-valid\.tsx\(\d+,\d+\): error/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
