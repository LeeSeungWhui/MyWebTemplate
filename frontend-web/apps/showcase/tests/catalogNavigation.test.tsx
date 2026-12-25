// @vitest-environment happy-dom
/**
 * 파일명: tests/catalogNavigation.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 카탈로그의 맨 위로 버튼, 좁은 화면 목차, 스크롤 현재 위치 검증
 */

import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByRole, queryAllByRole } from '../../../tools/testQueries.ts';
import { MobileTableOfContents } from '../src/features/catalog/MobileTableOfContents.tsx';
import { TableOfContents } from '../src/features/catalog/TableOfContents.tsx';
import { TopButton } from '../src/features/catalog/TopButton.tsx';

let container: HTMLDivElement;
let root: Root;
let sections: HTMLElement[];
let intersect: IntersectionObserverCallback;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  container = document.createElement('div');
  sections = ['buttons', 'icons'].map((id) => {
    const section = document.createElement('section');
    section.id = id;
    section.tabIndex = -1;
    return section;
  });
  document.body.append(...sections, container);
  root = createRoot(container);
  window.history.replaceState(null, '', '/component');
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 현재 테스트의 화면 렌더링 */
const render = (element: ReactNode): void => {
  act(() => root.render(element));
};

/** @description 문서 스크롤 위치 변경 알림 */
const scrollDocumentTo = (offset: number): void => {
  Object.defineProperty(window, 'scrollY', { value: offset, configurable: true });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
};

/** @description 섹션이 화면에 들어오거나 나간 관찰 결과 전달 */
const observe = (target: Element, isIntersecting: boolean): void => {
  act(() => intersect([{ target, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver));
};

test.each([
  [false, 'smooth'],
  [true, 'auto'],
])('back-to-top appears past 300px and respects reduced motion %s', (matches, behavior) => {
  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  document.body.append(main);
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  scrollDocumentTo(0);
  render(<TopButton />);
  scrollDocumentTo(300);
  expect(queryAllByRole(container, 'button', '맨 위로 이동')).toEqual([]);
  scrollDocumentTo(301);
  act(() => getByRole(container, 'button', '맨 위로 이동').click());
  expect(document.activeElement).toBe(main);
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior });
  scrollDocumentTo(0);
  expect(queryAllByRole(container, 'button', '맨 위로 이동')).toEqual([]);
});

/** @description 좁은 화면 목차를 열고 지정한 섹션 링크 조회 */
const openMobileToc = (hash: string): HTMLAnchorElement => {
  act(() => getByRole(container, 'button', '목차').click());
  const link = getByRole(container, 'dialog', '목차').querySelector<HTMLAnchorElement>(`a[href="${hash}"]`);
  if (!link) throw new Error(`Missing table of contents link ${hash}`);
  return link;
};

test('mobile contents closes, updates the address and focuses the chosen section', () => {
  render(<MobileTableOfContents />);
  expect(queryAllByRole(container, 'link')).toEqual([]);
  const link = openMobileToc('#icons');
  act(() => link.click());
  expect(queryAllByRole(container, 'dialog')).toEqual([]);
  expect(window.location.hash).toBe('#icons');
  expect(document.activeElement).toBe(sections[1]);
});

test('mobile contents scrolls again to the section already in the address', () => {
  window.history.replaceState(null, '', '#buttons');
  const scrollIntoView = vi.fn();
  sections[0].scrollIntoView = scrollIntoView;
  render(<MobileTableOfContents />);
  const link = openMobileToc('#buttons');
  act(() => link.click());
  expect(scrollIntoView).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(sections[0]);
});

test.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const)(
  'mobile contents leaves a %s click to the browser and stays open',
  (modifier) => {
    render(<MobileTableOfContents />);
    const link = openMobileToc('#icons');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, [modifier]: true });
    let isPreventedByToc: boolean | undefined;
    const stopNavigation = (clicked: Event): void => {
      isPreventedByToc = clicked.defaultPrevented;
      clicked.preventDefault();
    };
    window.addEventListener('click', stopNavigation);
    act(() => {
      link.dispatchEvent(event);
    });
    window.removeEventListener('click', stopNavigation);
    expect(isPreventedByToc).toBe(false);
    expect(queryAllByRole(container, 'dialog')).toHaveLength(1);
    expect(link.hasAttribute('aria-current')).toBe(false);
  },
);

test('mobile contents closes without moving when dismissed', () => {
  render(<MobileTableOfContents />);
  openMobileToc('#icons');
  act(() => getByRole(container, 'button', '닫기').click());
  expect(queryAllByRole(container, 'dialog')).toEqual([]);
  expect(window.location.hash).toBe('');
});

test('marks the first section on screen as the reader scrolls', () => {
  render(<TableOfContents />);
  const current = (): (string | null)[] =>
    [...container.querySelectorAll('a[aria-current="location"]')].map((link) => link.getAttribute('href'));
  expect(current()).toEqual([]);
  observe(sections[1], true);
  expect(current()).toEqual(['#icons']);
  observe(sections[0], true);
  expect(current()).toEqual(['#buttons']);
  observe(sections[0], false);
  expect(current()).toEqual(['#icons']);
  window.history.replaceState(null, '', '#unknown');
  act(() => {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  expect(current()).toEqual(['#icons']);
});
