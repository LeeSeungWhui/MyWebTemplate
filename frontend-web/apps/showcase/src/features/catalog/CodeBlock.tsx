/**
 * 파일명: src/features/catalog/CodeBlock.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 실행 예제와 동일한 TSX 소스 및 클립보드 복사
 */

import { Icon } from '../../components/Icon';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description Showcase 예제 원문 표시와 클립보드 복사 상태 안내 */
function CodeBlock({ source, title }: { source: string; title: string }) {
  const [ui, uiRef] = useEasyObjRef(() => ({ result: '' }));
  const uiObj = uiRef.current;
  const code = source.slice(source.indexOf('*/') + 2).trim();

  /** @description 화면에 표시된 원문 복사와 성공·실패 안내 */
  async function copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      uiObj.result = '코드를 복사했습니다.';
    } catch {
      uiObj.result = '복사할 수 없습니다. 코드를 선택해 복사해 주세요.';
    }
  }

  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border border-line">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2">
        <span className="text-xs font-semibold tracking-wide text-accent">구현 코드 · TSX</span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <span
            role="status"
            title={ui.result}
            className="truncate text-xs font-medium text-accent"
          >
            {ui.result}
          </span>
          <button
            type="button"
            aria-label={`${title} 코드 복사`}
            onClick={copyCode}
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-control bg-surface px-3 text-xs font-medium text-content shadow-xs transition-colors hover:border-accent/60 hover:bg-page hover:text-accent"
          >
            <Icon name="copy" />
            복사
          </button>
        </div>
      </figcaption>
      <pre className="max-h-[480px] overflow-auto bg-surface p-4 font-mono text-xs leading-relaxed text-content">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

export { CodeBlock };
