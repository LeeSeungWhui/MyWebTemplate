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
    <figure className="min-w-0 overflow-hidden rounded-md border border-line bg-page">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2">
        <span className="text-sm font-semibold text-accent">구현 코드 · TSX</span>
        <button
          type="button"
          aria-label={`${title} 코드 복사`}
          onClick={copyCode}
          className="inline-flex min-h-8 items-center gap-2 rounded-md border border-control px-3 text-sm text-content hover:bg-page hover:text-accent"
        >
          <Icon name="copy" />
          복사
        </button>
        {ui.result && (
          <span role="status" className="w-full text-sm text-content">
            {ui.result}
          </span>
        )}
      </figcaption>
      <pre className="max-h-[560px] overflow-auto p-4 font-mono text-sm text-content">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

export { CodeBlock };
