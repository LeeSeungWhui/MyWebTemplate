// @vitest-environment happy-dom
/**
 * 파일명: tests/catalog.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: v1 목차와 v2 라이브 문서 카탈로그의 SSR 구조 검증
 */

import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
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
  const toc = document.querySelector('nav[aria-label="컴포넌트 목차"]');
  expect(toc).not.toBeNull();
  expect(Array.from(toc?.querySelectorAll('a') ?? [], (node) => node.hash)).toEqual(
    sectionIds.map((id) => `#${id}`),
  );
  const sections = [...document.querySelectorAll('section[id]')];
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
