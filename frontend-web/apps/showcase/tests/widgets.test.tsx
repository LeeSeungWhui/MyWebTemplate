// @vitest-environment happy-dom
/**
 * 파일명: tests/widgets.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 편집기 서식·실행 취소, 차트 탐색, 툴팁 닫기 동작 검증
 */

import { act, type ReactNode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole } from '../../../tools/testQueries.ts';
import { EasyChart } from '../src/components/EasyChart.tsx';
import { EasyEditor } from '../src/components/EasyEditor.tsx';
import { Tooltip } from '../src/components/Tooltip.tsx';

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
  document.documentElement.removeAttribute('data-theme');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 현재 테스트의 화면 렌더링 */
const render = (element: ReactNode): void => {
  act(() => root.render(element));
};

/** @description 이름으로 찾은 버튼 */
const button = (name: string): HTMLButtonElement => getByRole<HTMLButtonElement>(container, 'button', name);

/** @description 이름으로 찾은 버튼 누르기 */
const press = (name: string): void => {
  act(() => button(name).click());
};

/** @description 원문을 보관하는 편집기 */
function EditorExample({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  return <EasyEditor label="메모" initial={initial} value={value} onChange={setValue} />;
}

/** @description 편집기의 여러 줄 입력 */
const editor = (): HTMLTextAreaElement => getByLabel<HTMLTextAreaElement>(container, '메모');

/** @description 사용자가 원문을 고쳐 쓴 입력 */
const write = (value: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(editor(), value);
    editor().dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
  });
};

test.each([
  ['굵게', '회의 메모', 0, 2, '**회의** 메모', '회의'],
  ['기울임', '회의 메모', 3, 5, '회의 *메모*', '메모'],
  ['코드', '실행 ', 3, 3, '실행 `내용`', '내용'],
  ['제목', '첫 줄\n둘째', 6, 6, '첫 줄\n# 둘째', '둘째'],
  ['목록', '', 0, 0, '- 내용', '내용'],
])('%s formats "%s" and leaves the formatted words selected', async (tool, initial, start, end, expected, selected) => {
  render(<EditorExample initial={initial} />);
  editor().setSelectionRange(start, end);
  press(tool);
  expect(editor().value).toBe(expected);
  expect(document.activeElement).toBe(editor());
  await vi.waitFor(() => expect(editor().value.slice(editor().selectionStart, editor().selectionEnd)).toBe(selected));
});

test('undoes edits one at a time and can undo a reset', () => {
  render(<EditorExample initial="원문" />);
  expect(button('실행취소').disabled).toBe(true);
  expect(button('초기화').disabled).toBe(true);
  write('원문 1');
  write('원문 12');
  press('초기화');
  expect(editor().value).toBe('원문');
  press('실행취소');
  expect(editor().value).toBe('원문 12');
  press('실행취소');
  expect(editor().value).toBe('원문 1');
  press('실행취소');
  expect(editor().value).toBe('원문');
  expect(button('실행취소').disabled).toBe(true);
});

test('keeps only the last fifty edits for undo', () => {
  render(<EditorExample initial="0" />);
  for (let edit = 1; edit <= 51; edit += 1) write(String(edit));
  for (let step = 0; step < 50; step += 1) press('실행취소');
  expect(editor().value).toBe('1');
  expect(button('실행취소').disabled).toBe(true);
});

/** @description Canvas 2D 그리기 기록 */
const stubCanvas = () => {
  const plot = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fillText: vi.fn(),
    stroke: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(plot as unknown as CanvasRenderingContext2D);
  return plot;
};

const SERIES_LIST = [
  { label: '완료', values: [5, 10] },
  { label: '진행', values: [7] },
];

/** @description 폭 500의 차트 표시 */
const renderChart = () => {
  vi.stubGlobal('ResizeObserver', undefined);
  const plot = stubCanvas();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 260));
  render(<EasyChart title="추이" labels={['9월', '10월']} series={SERIES_LIST} />);
  return { plot, canvas: getByRole(container, 'img', '추이') };
};

/** @description 차트에 보이는 선택 안내 */
const chartStatus = (): string | null => getByRole(container, 'status').textContent;

const CHART_PROMPT = '막대 위에 마우스를 올리거나 기간 버튼을 선택해 주세요.';

/** @description 차트 위 포인터 이동 */
const movePointer = (canvas: Element, clientX: number, clientY: number): void => {
  act(() => {
    canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX, clientY }));
  });
};

test.each([
  ['left of the plot', 20, 100],
  ['right of the plot', 490, 100],
  ['above the plot', 100, 10],
  ['below the plot', 100, 250],
])('clears the pointed value when the pointer is %s', (_place, x, y) => {
  const { canvas } = renderChart();
  movePointer(canvas, 100, 100);
  expect(chartStatus()).toBe('9월 · 완료 5');
  movePointer(canvas, x, y);
  expect(chartStatus()).toBe(CHART_PROMPT);
});

test('clears the value when the pointer leaves and when a period button loses focus', () => {
  const { canvas } = renderChart();
  movePointer(canvas, 400, 100);
  expect(chartStatus()).toBe('10월 · 완료 10');
  act(() => {
    canvas.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
  });
  expect(chartStatus()).toBe(CHART_PROMPT);
  press('10월: 10');
  expect(chartStatus()).toBe('10월 · 완료 10');
  act(() => button('10월: 10').focus());
  act(() => button('10월: 10').blur());
  expect(chartStatus()).toBe(CHART_PROMPT);
});

test('switching series drops the selection, redraws the new values and names a missing one', () => {
  const { plot } = renderChart();
  press('9월: 5');
  plot.fillText.mockClear();
  press('진행');
  expect(chartStatus()).toBe(CHART_PROMPT);
  expect(button('진행').getAttribute('aria-pressed')).toBe('true');
  const drawn = plot.fillText.mock.calls.map(([text]) => text);
  expect(drawn).toContain('7');
  expect(drawn).not.toContain('5');
  press('10월: 데이터 없음');
  expect(chartStatus()).toBe('10월 · 진행 데이터 없음');
});

test('redraws after a theme change and a window resize, and stops after leaving', async () => {
  const { plot, canvas } = renderChart();
  plot.clearRect.mockClear();
  document.documentElement.dataset.theme = 'dark';
  await vi.waitFor(() => expect(plot.clearRect).toHaveBeenCalledTimes(1));
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 320, 260));
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
  expect(plot.clearRect).toHaveBeenLastCalledWith(0, 0, 320, 260);
  expect((canvas as HTMLCanvasElement).width).toBe(320);
  act(() => root.render(null));
  const measure = vi.mocked(HTMLElement.prototype.getBoundingClientRect);
  measure.mockClear();
  plot.clearRect.mockClear();
  await act(async () => {
    window.dispatchEvent(new Event('resize'));
    document.documentElement.dataset.theme = 'light';
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(measure).not.toHaveBeenCalled();
  expect(plot.clearRect).not.toHaveBeenCalled();
});

/** @description 툴팁 감싸개에 포인터 진입·이탈 전달 */
const hover = (type: 'pointerover' | 'pointerout'): void => {
  act(() => {
    button('도움말').dispatchEvent(new PointerEvent(type, { bubbles: true, relatedTarget: document.body }));
  });
};

/** @description 툴팁이 감춰졌는지 확인 */
const isTooltipHidden = (): boolean => {
  const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
  if (!tooltip) throw new Error('Missing tooltip');
  return tooltip.hasAttribute('hidden');
};

test('a hovered tooltip closes on leave or Escape and reopens on the next hover', () => {
  render(<Tooltip label="도움말" text="본문" />);
  hover('pointerover');
  expect(isTooltipHidden()).toBe(false);
  hover('pointerout');
  expect(isTooltipHidden()).toBe(true);
  hover('pointerover');
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  expect(isTooltipHidden()).toBe(true);
  hover('pointerout');
  hover('pointerover');
  expect(isTooltipHidden()).toBe(false);
});

test('leaves the tooltip open when another layer already consumed Escape', () => {
  render(<Tooltip label="도움말" text="본문" />);
  hover('pointerover');
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  event.preventDefault();
  act(() => {
    document.dispatchEvent(event);
  });
  expect(isTooltipHidden()).toBe(false);
});
