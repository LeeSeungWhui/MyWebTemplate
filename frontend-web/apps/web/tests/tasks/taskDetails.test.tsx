// @vitest-environment happy-dom
/**
 * 파일명: tests/tasks/taskDetails.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상세의 금액 표시 검증
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { transport } from '../../src/api/transport.ts';
import { TaskDetails } from '../../src/features/tasks/TaskDetails.tsx';
import { GET_TASK } from '../../src/features/tasks/taskOperations.ts';
import type { ApiRouteContext } from '../../src/lib/api/client.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';
import { createIdentityChanges } from '../../src/lib/auth/session.ts';
import { createNotificationStore } from '../../src/lib/ui/notificationStore.ts';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test.each([
  ['12345.678901', '12,345.678901'],
  ['-1234.56789', '-1,234.56789'],
  ['0', '0'],
  ['10000000000000000303786028427003666890752', '10,000,000,000,000,000,303,786,028,427,003,666,890,752'],
])('task detail formats %s without rounding away decimals or appending currency', (amount, expected) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const notificationStore = createNotificationStore();
  const taskContext: ApiRouteContext = {
    apiClient: transport,
    identityChanges: createIdentityChanges(queryClient, notificationStore),
    queryClient,
    notificationStore,
  };
  routerState.context = taskContext;
  queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 1 } }), {
    status: true,
    message: '',
    result: {
      taskId: 1,
      taskNm: '업무',
      taskDesc: '',
      taskSt: 'ready',
      taskAmt: amount,
      tagJson: [],
      insertDt: '2026-12-24T14:30:00.000+00:00',
      updateDt: '2026-12-24T14:30:00.000+00:00',
    },
  });
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <TaskDetails taskId={1} isEditing={false} onMissing={vi.fn()} />
      </QueryClientProvider>,
    ),
  );
  expect(container.textContent).toContain(`금액: ${expected}`);
  expect(container.textContent).not.toContain(`${expected}원`);
});
