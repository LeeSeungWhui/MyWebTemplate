/**
 * 파일명: src/features/catalog/BadgeDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 상태 선택에 따른 중립·성공·오류 배지의 비교
 */

import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const states = [
  { tone: 'neutral', label: '대기' },
  { tone: 'success', label: '완료' },
  { tone: 'error', label: '오류' },
] as const;

type BadgeTone = (typeof states)[number]['tone'];

/** @description 상태 선택에 따른 중립·성공·오류 배지의 비교 */
function BadgeDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ tone: 'neutral' as BadgeTone }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {states.map(({ tone, label }) => (
          <Button
            key={tone}
            type="button"
            size="sm"
            tone="secondary"
            aria-pressed={ui.tone === tone}
            onClick={() => {
              uiObj.tone = tone;
            }}
          >
            {label} 상태
          </Button>
        ))}
      </div>
      <Badge tone={ui.tone}>{states.find(({ tone }) => tone === ui.tone)?.label}</Badge>
    </div>
  );
}

export { BadgeDocs };
