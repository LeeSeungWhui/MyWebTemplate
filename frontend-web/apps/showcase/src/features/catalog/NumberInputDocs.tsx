/**
 * 파일명: src/features/catalog/NumberInputDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 빈 값과 소수를 원문 문자열로 유지하는 범위 입력의 예제
 */

import { NumberInput } from '../../components/NumberInput';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 빈 값과 소수를 원문 문자열로 유지하는 범위 입력의 예제 */
function NumberInputDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ percent: '12.5' }));
  return (
    <div className="space-y-2">
      <NumberInput
        id="doc-progress-number"
        label="진행률 (%)"
        min={0}
        max={100}
        step={0.5}
        {...bind(ui, () => uiRef, 'percent')}
      />
      <p className="text-sm text-muted">입력 원문: {ui.percent || '빈 값'}</p>
    </div>
  );
}

export { NumberInputDocs };
