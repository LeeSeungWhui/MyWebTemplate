/**
 * 파일명: tests/easy/easyRef.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 중첩 쓰기, 구독 범위, 제어 입력 및 안정 ID 목록 테스트
 */

// @vitest-environment happy-dom
import { act, Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { bind } from '../../src/lib/easy/bind';
import { useEasyListRef } from '../../src/lib/easy/useEasyListRef';
import { useEasyObjRef } from '../../src/lib/easy/useEasyObjRef';

const container = document.createElement('div');
function Filter() {
  const [ui, uiRef] = useEasyObjRef(() => ({ filters: { keyword: '초기' }, unrelated: 0 }));
  const uiObj = uiRef.current;
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          uiObj.filters.keyword = '한글';
        }}
      >
        {ui.filters.keyword}
      </button>
      <button
        type="button"
        onClick={() => {
          uiObj.unrelated += 1;
        }}
      >
        unrelated
      </button>
    </div>
  );
}

function Editor() {
  const [ui, uiRef] = useEasyObjRef(() => ({ keyword: '' }));
  const field = bind(ui, () => uiRef, 'keyword');
  return (
    <button type="button" onClick={() => field.onValueChange('ᄒ한글')}>
      {field.value}
    </button>
  );
}
function List() {
  const [task, taskRef] = useEasyListRef(() => [
    { id: 'a', title: 'A' },
    { id: 'b', title: 'B' },
  ]);
  const taskList = taskRef.current;
  return (
    <>
      <button type="button" onClick={() => taskList.reverse()}>
        reverse
      </button>
      <button
        type="button"
        onClick={() => {
          const target = taskList.find((row) => row.id === 'a');
          if (target) target.title = 'updated';
        }}
      >
        update
      </button>
      <output>{task.map((row) => row.title).join(',')}</output>
    </>
  );
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterEach(() => vi.unstubAllGlobals());

test('nested writes update only accessed views and do not bleed into another instance', () => {
  let renders = 0;

  const root = createRoot(container);
  try {
    act(() =>
      root.render(
        <>
          <Profiler
            id="primary"
            onRender={() => {
              renders += 1;
            }}
          >
            <Filter />
          </Profiler>
          <Filter />
        </>,
      ),
    );
    const [primary, unrelated, other] = container.querySelectorAll('button');
    const before = renders;
    act(() => unrelated.click());
    expect(renders).toBe(before);
    act(() => primary.click());
    expect([primary.textContent, other.textContent]).toEqual(['한글', '초기']);
  } finally {
    act(() => root.unmount());
  }
});

test('key binding synchronously displays the submitted input value', () => {
  const root = createRoot(container);
  try {
    act(() => root.render(<Editor />));
    act(() => container.querySelector('button')?.click());
    expect(container.textContent).toBe('ᄒ한글');
  } finally {
    act(() => root.unmount());
  }
});

test('an item changes by stable ID after the list is reordered', () => {
  const root = createRoot(container);
  try {
    act(() => root.render(<List />));
    const [reverse, update] = container.querySelectorAll('button');
    act(() => reverse.click());
    act(() => update.click());
    expect(container.querySelector('output')?.textContent).toBe('B,updated');
  } finally {
    act(() => root.unmount());
  }
});
