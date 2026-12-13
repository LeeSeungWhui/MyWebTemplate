/**
 * 파일명: src/lib/inlineFormat.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 승인된 인라인 문법만 안전한 React 노드로 변환
 */

import { Fragment, type ReactNode } from 'react';

/** 인라인 미리보기 조각 계약 */
interface InlineFragment {
  /** 안정 조각 식별자 */
  id: string;
  /** 조각 표시 노드 */
  content: ReactNode;
}

/**
 * @description 승인된 인라인 문법을 안정 키가 있는 React 노드로 변환
 * @param sourceText - 변환할 줄 원문
 * @returns 굵게·기울임·코드를 포함한 인라인 노드
 * @throws 없음
 */
const formatInlineText = (sourceText: string): ReactNode => {
  const partList = sourceText.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  const fragmentList: InlineFragment[] = [];
  let offset = 0;
  for (const [partIndex, part] of partList.entries()) {
    if (!part) continue;
    let content: ReactNode = part;
    if (partIndex % 2 === 1) {
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**'))
        content = <strong>{part.slice(2, -2)}</strong>;
      else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) content = <em>{part.slice(1, -1)}</em>;
      else if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
        content = <code className="rounded-md bg-page px-1 font-mono">{part.slice(1, -1)}</code>;
    }
    fragmentList.push({ id: `inline-${offset}`, content });
    offset += part.length;
  }
  return fragmentList.map((fragment) => <Fragment key={fragment.id}>{fragment.content}</Fragment>);
};

export { formatInlineText };
