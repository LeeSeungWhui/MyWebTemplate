// @vitest-environment happy-dom
/**
 * 파일명: tests/form/fieldErrors.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 회원가입·프로필·업무 필터가 첫 오류 문구와 초점을 해당 필드에 맞추는지 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel } from '../../../../tools/testQueries.ts';
import { ProfileForm } from '../../src/features/settings/ProfileForm.tsx';
import { TaskFilters } from '../../src/features/tasks/TaskFilters.tsx';
import type { TaskFilterValues } from '../../src/features/tasks/useFilterForm.ts';
import { getRouter } from '../../src/router.tsx';
import { SignupView } from '../../src/routes/signup/-view.tsx';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));
const send = vi.fn(async () => {});

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const { createElement } = await import('react');
  return {
    ...(await importOriginal<object>()),
    useRouter: () => ({ options: { context: routerState.context } }),
    Link: ({ to, children }: { to: string; children: ReactNode }) => createElement('a', { href: to }, children),
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  send.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

/** @description 시작 필터가 다른 업무 필터 폼 */
const filterForm = (filters: TaskFilterValues): ReactNode => <TaskFilters filters={filters} onApply={send} />;

test.each<[string, ReactNode, Record<string, string>, string, string]>([
  ['signup name', <SignupView key="name" />, {}, '이름', '이름을 2자 이상 입력해 주세요.'],
  [
    'signup email',
    <SignupView key="email" />,
    { 이름: '홍길동', 이메일: 'a' },
    '이메일',
    '올바른 이메일 주소를 입력해 주세요.',
  ],
  [
    'signup password',
    <SignupView key="password" />,
    { 이름: '홍길동', 이메일: 'a@example.com', 비밀번호: '1234567' },
    '비밀번호',
    '비밀번호를 8자 이상 입력해 주세요.',
  ],
  [
    'profile name',
    <ProfileForm key="profile" userLabel="member" profileName="이" onSave={send} />,
    {},
    '이름',
    '이름을 2자 이상 입력해 주세요.',
  ],
  [
    'filter keyword',
    filterForm({ q: '가'.repeat(101), pageSize: 99 }),
    {},
    '업무 검색',
    '검색어는 100자 이하로 입력해 주세요.',
  ],
  [
    'filter page size',
    filterForm({ pageSize: 99 }),
    {},
    '페이지당 업무',
    '페이지당 업무 수는 1 이상 50 이하로 선택해 주세요.',
  ],
])('%s shows its own error and takes the focus after confirmation', async (_name, view, values, target, message) => {
  const { context } = getRouter().options;
  routerState.context = context;
  await act(async () =>
    root.render(
      <QueryClientProvider client={context.queryClient}>
        <ValidationHost>{view}</ValidationHost>
      </QueryClientProvider>,
    ),
  );
  for (const [label, value] of Object.entries(values)) {
    const input = getByLabel(container, label);
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
    });
  }
  await act(async () => container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
  const dialog = container.querySelector<HTMLDialogElement>('dialog[open]');
  expect(dialog?.textContent).toContain(message);
  await act(async () => [...(dialog?.querySelectorAll('button') ?? [])].at(-1)?.click());
  expect(document.activeElement).toBe(getByLabel(container, target));
  expect(send).not.toHaveBeenCalled();
});
