// @vitest-environment happy-dom
/**
 * 파일명: tests/catalog.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: v1 목차와 v2 라이브 문서 카탈로그의 SSR 구조 검증
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { TableOfContents } from '../src/features/catalog/TableOfContents';
import { CatalogView } from '../src/routes/component/-view';

const sectionIds = [
  'dataclass',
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

/** @description 서버 렌더링에서 v1 순서·링크·예제·복사 UI와 엄격한 스타일 계약 확인 */
test('renders the full v1 section order and 33 matching links with live v2 examples', () => {
  const markup = renderToStaticMarkup(<CatalogView />);
  const document = new DOMParser().parseFromString(markup, 'text/html');
  const main = document.querySelector('main#main-content[tabindex="-1"]');
  expect(main).not.toBeNull();
  expect(Array.from(document.querySelectorAll('h1'), (node) => node.textContent)).toEqual([
    '컴포넌트 카탈로그',
  ]);
  expect(main?.textContent).toContain('구현 카탈로그');
  const toc = document.querySelector('nav[aria-label="컴포넌트 목차"]');
  expect(toc).not.toBeNull();
  expect(Array.from(toc?.querySelectorAll('a') ?? [], (node) => node.hash)).toEqual(
    sectionIds.map((id) => `#${id}`),
  );
  const sections = [...document.querySelectorAll('section[id]')];
  expect(sections).toHaveLength(33);
  expect(sections.map((section) => section.id)).toEqual(sectionIds);
  for (const section of sections) {
    const heading = document.getElementById(section.getAttribute('aria-labelledby') ?? '');
    expect(heading?.tagName, section.id).toBe('H2');
    expect(section.querySelector('dl dt'), section.id).not.toBeNull();
    expect(section.querySelector('pre code')?.textContent, section.id).toContain('export {');
    expect(
      section.querySelector('figure button[aria-label$="코드 복사"]'),
      section.id,
    ).not.toBeNull();
  }
  expect(document.querySelector('#comboboxes input')?.getAttribute('placeholder')).toBe(
    '팀 이름을 검색해 주세요',
  );
  expect(document.querySelector('#pagination nav')?.getAttribute('aria-label')).toBe(
    '예제 작업 페이지 이동',
  );
  const dataClass = document.querySelector('section#dataclass code')?.textContent;
  expect(dataClass).toContain('useEasyObjRef');
  expect(dataClass).toContain('useEasyListRef');
  expect(dataClass).toContain('...bind(ui, () => uiRef');
  expect(document.querySelector('button[aria-label="맨 위로 이동"]')?.hasAttribute('hidden')).toBe(
    true,
  );
  expect(markup).not.toContain(' style=');
  expect(document.querySelector('svg')).toBeNull();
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
