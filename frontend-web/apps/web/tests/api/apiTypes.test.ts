/**
 * 파일명: tests/api/apiTypes.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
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
import { GET_SESSION } from '@/features/auth/authOperations';
const BadUseGet = () => Api.useGet(GET_SESSION, undefined, { client: null });
export { BadUseGet };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-use-post-client.tsx'),
      `import * as Api from '@/lib/api';
import { REQUEST_RESET } from '@/features/auth/authOperations';
const useDemoPost = () => {
  const mutation = Api.usePost(REQUEST_RESET);
  void mutation.mutateAsync({ body: { email: 'draft@example.invalid' }, client: null });
};
export { useDemoPost };
`,
    );
    writeFileSync(
      join(tempDir, 'probe-valid.tsx'),
      `import * as Api from '@/lib/api';
import { REQUEST_RESET } from '@/features/auth/authOperations';
import { GET_SESSION } from '@/features/auth/authOperations';
import type { TaskEdit } from '@/features/tasks/parseTaskBody';
import { GET_TASK, LIST_TASKS, CREATE_TASK, UPDATE_TASK, DELETE_TASK } from '@/features/tasks/taskOperations';
const useValidCalls = () => {
  const query = { page: 2, taskSt: 'ready', sort: 'task_nm_desc' };
  const path = { taskId: 1 };
  const body = { taskNm: 'draft', taskSt: 'ready' };
  const headers = { 'Idempotency-Key': 'key' };
  Api.useGet(LIST_TASKS, { query });
  Api.useGet(GET_TASK, { path });
  void Api.usePost(CREATE_TASK).mutateAsync({ body, headers });
  void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskAmt: '0' } });
  const partial: TaskEdit = { taskAmt: null, tagJson: [] };
  void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: partial });
  void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { tagJson: ['태그'], taskDesc: '' } });
  void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { tagJson: [], taskDesc: null } });
  void Api.usePost(DELETE_TASK).mutateAsync({ path });
  const membership = Api.useGet(GET_SESSION, undefined, { enabled: false });
  const mutation = Api.usePost(REQUEST_RESET, { showLoading: true });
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
import { LIST_TASKS as list, DELETE_TASK as remove } from '@/features/tasks/taskOperations';
declare const context: ApiRouteContext;
const input = { query: { page: 2 }, ${field}: 'foreign' };
const mutationInput = { path: { taskId: 1 }, ${field}: 'foreign' };
void Api.loadData(context, list, input);
Api.useGet(list, input);
void Api.usePost(remove).mutateAsync(mutationInput);
`,
      );
    }
    writeFileSync(
      join(tempDir, 'probe-operation.tsx'),
      `import * as Api from '@/lib/api';
import { LIST_TASKS as list, GET_TASK as detail, CREATE_TASK as add, DELETE_TASK as remove } from '@/features/tasks/taskOperations';
const extra = { path: { taskId: 1 }, body: { taskNm: 'draft' } };
const headers = { 'Idempotency-Key': 'key', Authorization: 'forbidden' };
Api.useGet(detail);
Api.useGet(list, { path: { taskId: 2 } });
void Api.usePost(remove).mutateAsync(extra);
void Api.usePost(remove).mutateAsync({ path: { taskId: 2 }, headers: { 'Idempotency-Key': 'key' } });
void Api.usePost(add).mutateAsync({ body: { taskNm: '테스트', taskAmt: '1', taskSt: 'ready' }, headers });
Api.useGet(add);
Api.usePost(list);
Api.useGet(list, undefined, { staleTime: 600 });
Api.usePost(add, { retry: 1 });
`,
    );
    writeFileSync(
      join(tempDir, 'probe-nested.tsx'),
      `import * as Api from '@/lib/api';
import type { ApiRouteContext } from '@/lib/api/client';
import { GET_TASK, LIST_TASKS, CREATE_TASK, UPDATE_TASK } from '@/features/tasks/taskOperations';
declare const context: ApiRouteContext;
const query = { page: 2, other: 0 };
const path = { taskId: 1, extra: 9 };
const body = { taskNm: 'draft', taskSt: 'ready', privateValue: true };
void Api.loadData(context, LIST_TASKS, { query });
Api.useGet(GET_TASK, { path });
void Api.usePost(CREATE_TASK).mutateAsync({ body });
void Api.usePost(UPDATE_TASK).mutateAsync({ path: { taskId: 1 }, body });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskAmt: '0' } });
void Api.usePost(CREATE_TASK).mutateAsync({ path: { taskId: 1 }, body: { taskNm: 'draft', taskSt: 'ready' } });
`,
    );
    writeFileSync(
      join(tempDir, 'probe-retired.tsx'),
      `import * as Api from '@/lib/api';
import { GET_TASK, LIST_TASKS, CREATE_TASK, UPDATE_TASK, DELETE_TASK } from '@/features/tasks/taskOperations';
const path = { taskId: 1 };
const legacyPath = { dataId: 2 };
const query = { taskSt: 'ready', status: 'ready' };
const body = { taskNm: 'draft', taskSt: 'ready', title: 'draft' };
const headers = { 'Idempotency-Key': 'key' };
Api.useGet(GET_TASK, { path: legacyPath });
Api.useGet(GET_TASK, { path: { ...path, ...legacyPath } });
Api.useGet(LIST_TASKS, { query: { status: 'ready' } });
Api.useGet(LIST_TASKS, { query });
void Api.usePost(CREATE_TASK).mutateAsync({ body });
void Api.usePost(CREATE_TASK).mutateAsync({ body: { title: 'draft', status: 'ready' } });
void Api.usePost(CREATE_TASK).mutateAsync({ body: { taskNm: 'draft' } });
void Api.usePost(CREATE_TASK).mutateAsync({ body: { taskSt: 'ready' } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { amount: 0 } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskAmt: '0', tags: [] } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskAmt: 0 } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { tagJson: '태그' } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskId: 2, taskAmt: '0' } });
void Api.usePost(UPDATE_TASK).mutateAsync({ path, body: { taskAmt: '0' }, headers });
void Api.usePost(UPDATE_TASK).mutateAsync({ body: { taskAmt: '0' } });
void Api.usePost(DELETE_TASK).mutateAsync({ path: legacyPath });
void Api.usePost(DELETE_TASK).mutateAsync({ path, body: {} });
`,
    );
    const diagnostics = runApiProbeTypecheck(configPath);
    for (let line = 8; line <= 24; line++) expect(diagnostics).toContain(`probe-retired.tsx(${line},`);
    for (let line = 8; line <= 13; line++) expect(diagnostics).toContain(`probe-nested.tsx(${line},`);
    for (const line of [5, 6, 7, 8, 9, 10, 11, 12, 13]) expect(diagnostics).toContain(`probe-operation.tsx(${line},`);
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
