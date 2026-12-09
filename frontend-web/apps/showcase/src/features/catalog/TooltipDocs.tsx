/**
 * 파일명: src/features/catalog/TooltipDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 호버와 키보드 포커스에서 보조 설명을 표시하는 예제
 */

import { Tooltip } from '../../components/Tooltip';

/** @description 호버와 키보드 포커스에서 보조 설명을 표시하는 예제 */
function TooltipDocs() {
  return <Tooltip label="툴팁 도움말" text="마우스를 올리거나 Tab으로 포커스를 옮겨 보세요." />;
}

export { TooltipDocs };
