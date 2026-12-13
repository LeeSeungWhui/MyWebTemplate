/**
 * 파일명: src/features/catalog/CodeBlock.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 실행 예제와 동일한 TSX 소스 및 클립보드 복사
 */

import { Icon } from '@myweb/ui/Icon';
import { type JSX, useEffect, useRef, useState } from 'react';

/** 구현 코드 블록 계약 */
interface CodeBlockProps {
  /** 표시할 TSX 원문 */
  source: string;
  /** 스크롤 영역과 복사 버튼의 접근 가능한 이름에 사용할 제목 */
  title: string;
}

/**
 * @description Showcase 예제 원문 표시와 클립보드 복사 상태 안내
 * @param props - 원문과 제목
 * @returns 실행 예제 원문과 복사 버튼
 * @throws 없음
 */
const CodeBlock = ({ source, title }: CodeBlockProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const code = source.slice(source.indexOf('*/') + 2).trim();

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [copyStatus, setCopyStatus] = useState('');
  const [isScrollable, setIsScrollable] = useState(false);
  const codePanelRef = useRef<HTMLPreElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 화면에 표시된 원문 복사와 성공·실패 안내
   * @returns 없음
   * @throws 없음
   */
  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('코드를 복사했습니다.');
    } catch {
      setCopyStatus('복사할 수 없습니다. 코드를 선택해 복사해 주세요.');
    }
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 코드나 표시 영역 크기가 달라질 때 스크롤이 필요한 원문만 탭 순서에 포함 */
  useEffect(() => {
    const codePanel = codePanelRef.current;
    if (!codePanel) return;
    const observer = new ResizeObserver(() => {
      setIsScrollable(codePanel.scrollWidth > codePanel.clientWidth || codePanel.scrollHeight > codePanel.clientHeight);
    });
    observer.observe(codePanel);
    if (codePanel.firstElementChild) observer.observe(codePanel.firstElementChild);
    return () => observer.disconnect();
  }, []);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border border-line">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2">
        <span className="text-xs font-semibold tracking-normal text-accent">구현 코드 · TSX</span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <span role="status" title={copyStatus} className="truncate text-xs font-medium text-accent">
            {copyStatus}
          </span>
          <button
            type="button"
            aria-label={`${title} 코드 복사`}
            onClick={handleCopy}
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-control bg-surface px-3 text-xs font-medium text-content shadow-xs transition-colors hover:border-accent/60 hover:bg-page hover:text-accent"
          >
            <Icon name="copy" />
            복사
          </button>
        </div>
      </figcaption>
      <pre
        tabIndex={isScrollable ? 0 : undefined}
        ref={codePanelRef}
        title={`${title} 구현 코드`}
        className="max-h-[30rem] overflow-auto bg-surface p-4 font-mono text-xs leading-relaxed text-content focus-visible:-outline-offset-[0.1875rem]"
      >
        <code className="w-max block">{code}</code>
      </pre>
    </figure>
  );
};

export { CodeBlock };
