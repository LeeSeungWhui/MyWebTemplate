// @vitest-environment happy-dom
/**
 * 파일명: tests/catalog.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 목차와 문서·실행 예제 카탈로그의 SSR 구조 검증
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { getByLabel, getByRole } from '../../../tools/testQueries.ts';
import { EasyChart } from '../src/components/EasyChart.tsx';
import { AppFormDocs } from '../src/features/catalog/AppFormDocs.tsx';
import { CodeBlock } from '../src/features/catalog/CodeBlock.tsx';
import { TableOfContents } from '../src/features/catalog/TableOfContents.tsx';
import { CatalogView } from '../src/routes/component/-view.tsx';

const sectionIds = [
  'forms',
  'buttons',
  'icons',
  'inputs',
  'textareas',
  'selects',
  'checkboxes',
  'checkbuttons',
  'radioboxes',
  'radiobuttons',
  'switches',
  'number-inputs',
  'datetime-inputs',
  'comboboxes',
  'dropdowns',
  'loading',
  'alerts',
  'confirms',
  'toasts',
  'tooltips',
  'badges',
  'stats',
  'skeletons',
  'empties',
  'cards',
  'tables',
  'pagination',
  'tabs',
  'drawers',
  'modals',
  'editors',
  'easychart',
  'pdfviewer',
];

/** @description 서버 렌더링에서 순서·링크·예제·복사 UI와 엄격한 스타일 계약 확인 */
test('renders the full section order and 33 matching links with live examples', () => {
  const markup = renderToStaticMarkup(<CatalogView />);
  const document = new DOMParser().parseFromString(markup, 'text/html');
  const main = document.querySelector('main#main-content[tabindex="-1"]');
  expect(main).not.toBeNull();
  expect(Array.from(document.querySelectorAll('h1'), (node) => node.textContent)).toEqual(['컴포넌트 카탈로그']);
  expect(main?.textContent).toContain('구현 카탈로그');
  const toc = document.querySelector('nav[aria-label="컴포넌트 목차"]');
  expect(toc).not.toBeNull();
  expect(Array.from(toc?.querySelectorAll('a') ?? [], (node) => node.hash)).toEqual(sectionIds.map((id) => `#${id}`));
  const sections = [...document.querySelectorAll('section[id]')];
  expect(sections).toHaveLength(33);
  expect(sections.map((section) => section.id)).toEqual(sectionIds);
  for (const section of sections) {
    const heading = document.getElementById(section.getAttribute('aria-labelledby') ?? '');
    expect(heading?.tagName, section.id).toBe('H2');
    expect(section.querySelector('dl dt'), section.id).not.toBeNull();
    expect(section.querySelector('pre code')?.textContent, section.id).toContain('export {');
    const panel = section.querySelector('figure > pre');
    expect(panel?.getAttribute('role'), section.id).not.toBe('region');
    expect(panel?.getAttribute('title'), section.id).toBe(`${heading?.textContent} 구현 코드`);
    expect(section.querySelector('figure button[aria-label$="코드 복사"]'), section.id).not.toBeNull();
  }
  const comboboxSection = sections[sectionIds.indexOf('comboboxes')];
  expect(getByRole(comboboxSection, 'combobox', '예제 팀 검색').getAttribute('placeholder')).toBe(
    '팀 이름을 검색해 주세요',
  );
  expect(
    sections[sectionIds.indexOf('pagination')].contains(getByRole(document, 'navigation', '예제 작업 페이지 이동')),
  ).toBe(true);
  const [formSection] = sections;
  expect(getByRole(formSection, 'heading', '폼 (useAppForm)').tagName).toBe('H2');
  const formSource = formSection.querySelector('code')?.textContent;
  expect(formSource).toContain('useAppForm');
  expect(formSource).toContain('form.AppField');
  expect(formSource).toContain('taskValidation.parse(value)');
  expect(formSource).not.toContain('useEasyObjRef');
  expect(formSection.textContent).toContain('목록에 1개 업무');
  expect(document.querySelector('button[aria-label="맨 위로 이동"]')?.hasAttribute('hidden')).toBe(true);
  expect(markup).not.toContain(' style=');
  expect(document.querySelector('svg')).toBeNull();
});

test('supports keyboard focus and native scroll keys without changing the text copied', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let updateSize: ResizeObserverCallback | undefined;
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        updateSize = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const snippet = 'export const title = "업무";';
  try {
    act(() => root.render(<CodeBlock source={`/** 설명 */\n  ${snippet}  \n`} title="업무" />));
    const panel = container.querySelector('pre');
    const button = container.querySelector('button');
    if (!panel || !button) throw new Error('Missing code or copy action');
    expect(panel.title).toBe('업무 구현 코드');
    const resize = (width: number, height: number) => {
      Object.defineProperties(panel, {
        clientWidth: { value: width, configurable: true },
        clientHeight: { value: height, configurable: true },
        scrollWidth: { value: 320, configurable: true },
        scrollHeight: { value: 480, configurable: true },
      });
      act(() => updateSize?.([], {} as ResizeObserver));
    };
    resize(320, 480);
    expect(panel.hasAttribute('tabindex')).toBe(false);
    resize(319, 480);
    expect(panel.tabIndex).toBe(0);
    resize(320, 479);
    expect(panel.tabIndex).toBe(0);
    panel.focus();
    expect(document.activeElement).toBe(panel);
    for (const key of ['PageDown', 'ArrowRight']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      panel.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(panel.textContent).toBe(snippet);
    await act(async () => button.click());
    expect(writeText).toHaveBeenCalledExactlyOnceWith(snippet);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('코드를 복사했습니다.');
    resize(320, 480);
    expect(panel.hasAttribute('tabindex')).toBe(false);
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
  expect(disconnect).toHaveBeenCalledOnce();
});

test.each([1, 2])('redraws height-only resizes and aligns pointer and keyboard at DPR %i', (ratio) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('devicePixelRatio', ratio);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  let resize: ResizeObserverCallback | undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  const plot = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fillText: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(plot as unknown as CanvasRenderingContext2D);
  try {
    act(() =>
      root.render(<EasyChart title="차트" labels={['가', '나']} series={[{ label: '건', values: [5, 10] }]} />),
    );
    const canvas = container.querySelector('canvas');
    if (!canvas || !resize) throw new Error('Missing chart viewport');
    for (const height of [260, 390]) {
      const bounds = new DOMRect(0, 0, 500, height);
      resize([{ contentRect: bounds } as ResizeObserverEntry], {} as ResizeObserver);
      expect(canvas.width).toBe(500 * ratio);
      expect(canvas.height).toBe(height * ratio);
      expect(plot.clearRect).toHaveBeenLastCalledWith(0, 0, 500, height);
    }
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 390));
    act(() => canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 390, clientY: 350 })));
    expect(container.querySelector('[role="status"]')?.textContent).toBe('나 · 건 10');
    const button = container.querySelector<HTMLButtonElement>('button[aria-label="가: 5"]');
    act(() => button?.focus());
    expect(container.querySelector('[role="status"]')?.textContent).toBe('가 · 건 5');
    act(() => button?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(button?.getAttribute('aria-pressed')).toBe('false');
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

test('uses the current section scroll margin after viewport changes', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const margins: string[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(_callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
        margins.push(options.rootMargin ?? '');
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  const section = document.createElement('section');
  section.id = 'forms';
  section.style.scrollMarginTop = '96px';
  const container = document.createElement('div');
  document.body.append(section, container);
  const root = createRoot(container);
  try {
    act(() => root.render(<TableOfContents />));
    section.style.scrollMarginTop = '24px';
    act(() => window.dispatchEvent(new Event('resize')));
    expect(margins).toEqual(['-96px 0px 0px', '-24px 0px 0px']);
  } finally {
    act(() => root.unmount());
    container.remove();
    section.remove();
    vi.unstubAllGlobals();
  }
});

test('marks the deep link, a new selection and browser hash changes in the table of contents', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const initialUrl = window.location.href;
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const current = () => container.querySelector('a[aria-current="location"]')?.getAttribute('href');
  try {
    window.history.replaceState(null, '', '#buttons');
    act(() => root.render(<TableOfContents onNavigate={(event) => event.preventDefault()} />));
    expect(current()).toBe('#buttons');

    const table = container.querySelector<HTMLAnchorElement>('a[href="#tables"]');
    act(() => table?.click());
    expect(current()).toBe('#tables');
    expect(window.location.hash).toBe('#buttons');

    window.history.replaceState(null, '', '#easychart');
    act(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(current()).toBe('#easychart');
    expect(container.querySelectorAll('a[aria-current="location"]')).toHaveLength(1);
  } finally {
    act(() => root.unmount());
    container.remove();
    window.history.replaceState(null, '', initialUrl);
    vi.unstubAllGlobals();
  }
});

test('adds a trimmed task through the AppForm example and removes the seeded row', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    act(() => root.render(<AppFormDocs />));
    const input = getByLabel(container, '새 업무 이름');
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, '  정리된 업무  ');
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: '  정리된 업무  ' }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('정리된 업무');
    expect(container.textContent).toContain('목록에 2개 업무');
    const removeButton = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.getAttribute('aria-label') === '목록에 들어 있는 첫 업무 제거',
    );
    act(() => removeButton?.click());
    expect(container.textContent).toContain('목록에 1개 업무');
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
