/**
 * 파일명: tools/testQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 세 패키지의 화면 시험이 요소를 id 대신 역할·이름·레이블로 찾는 조회
 */

const roleSelectorMap = {
  alert: '[role="alert"]',
  alertdialog: '[role="alertdialog"]',
  button: 'button:not([role]), [role="button"]',
  checkbox: 'input[type="checkbox"]:not([role])',
  combobox: '[role="combobox"], select',
  dialog: 'dialog:not([role]), [role="dialog"]',
  heading: 'h1, h2, h3, h4, h5, h6',
  img: '[role="img"]',
  link: 'a[href]',
  menuitem: '[role="menuitem"]',
  navigation: 'nav',
  region: 'section[aria-label], section[aria-labelledby], [role="region"]',
  status: '[role="status"]',
  switch: '[role="switch"]',
};
const HIDDEN_SELECTOR = '[hidden], [inert], [aria-hidden="true"], dialog:not([open])';

/** @description 보조기기에 숨긴 장식을 뺀 글자 */
const readText = (element: Element): string => {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll(HIDDEN_SELECTOR)) hidden.remove();
  return (copy.textContent ?? '').trim();
};

/** @description aria-label, aria-labelledby, 레이블, 내용 순서로 읽은 접근 가능한 이름 */
const readName = (element: Element): string => {
  const ownName = element.getAttribute('aria-label');
  if (ownName) return ownName;
  const labelIds = element.getAttribute('aria-labelledby');
  if (labelIds) {
    const labels = labelIds.split(/\s+/).map((labelId) => element.ownerDocument.getElementById(labelId));
    return labels.map((label) => (label ? readText(label) : '')).join(' ');
  }
  const { labels } = element as HTMLInputElement;
  return labels?.length ? readText(labels[0]) : readText(element);
};

/**
 * @description 화면에 드러난 요소를 역할과 이름으로 모두 조회
 * @param root - 찾을 범위
 * @param role - 요소의 역할
 * @param name - 접근 가능한 이름 전체, 생략하면 이름과 무관
 * @returns 문서 순서의 요소 목록
 * @throws 없음
 */
const queryAllByRole = <TElement extends HTMLElement = HTMLElement>(
  root: ParentNode,
  role: keyof typeof roleSelectorMap,
  name?: string,
): TElement[] =>
  [...root.querySelectorAll<TElement>(roleSelectorMap[role])].filter(
    (element) => !element.closest(HIDDEN_SELECTOR) && (name === undefined || readName(element) === name),
  );

/**
 * @description 역할과 이름이 맞는 하나뿐인 요소 조회
 * @param root - 찾을 범위
 * @param role - 요소의 역할
 * @param name - 접근 가능한 이름 전체, 생략하면 이름과 무관
 * @returns 일치하는 요소
 * @throws 일치하는 요소가 없거나 둘 이상이면 오류
 */
const getByRole = <TElement extends HTMLElement = HTMLElement>(
  root: ParentNode,
  role: keyof typeof roleSelectorMap,
  name?: string,
): TElement => {
  const elements = queryAllByRole<TElement>(root, role, name);
  if (elements.length !== 1) throw new Error(`Expected one ${role} "${name ?? '*'}", found ${elements.length}`);
  return elements[0];
};

/**
 * @description 레이블이 붙은 하나뿐인 입력 조회
 * @param root - 찾을 범위
 * @param label - 화면 레이블이나 aria-label 전체
 * @returns 일치하는 입력
 * @throws 일치하는 입력이 없거나 둘 이상이면 오류
 */
const getByLabel = <TElement extends HTMLElement = HTMLInputElement>(root: ParentNode, label: string): TElement => {
  const elements = [...root.querySelectorAll<TElement>('input, select, textarea, [aria-pressed]')].filter(
    (element) => !element.closest(HIDDEN_SELECTOR) && readName(element) === label,
  );
  if (elements.length !== 1) throw new Error(`Expected one control "${label}", found ${elements.length}`);
  return elements[0];
};

/**
 * @description 입력에 설명으로 연결된 요소 조회
 * @param control - 설명이 붙은 입력
 * @returns 오류 문단을 포함한 설명 요소 목록
 * @throws 연결한 id의 요소가 없으면 오류
 */
const queryDescriptions = (control: Element): HTMLElement[] =>
  (control.getAttribute('aria-describedby')?.split(/\s+/) ?? []).map((describedId) => {
    const description = control.ownerDocument.getElementById(describedId);
    if (!description) throw new Error(`Missing description "${describedId}"`);
    return description;
  });

export { getByLabel, getByRole, queryAllByRole, queryDescriptions };
