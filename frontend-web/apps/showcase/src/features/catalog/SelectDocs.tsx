/**
 * 파일명: src/features/catalog/SelectDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제어형 네이티브 선택과 사용할 수 없는 옵션의 예제
 */

import { Select } from '../../components/Select';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const frequencies = [
  { value: 'daily', label: '매일' },
  { value: 'weekly', label: '매주' },
  { value: 'monthly', label: '매월 (미지원)', disabled: true },
];

/** @description 제어형 네이티브 선택과 사용할 수 없는 옵션의 예제 */
function SelectDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ frequency: 'weekly' }));
  return (
    <div className="space-y-2">
      <Select
        id="doc-frequency"
        label="요약 알림 주기"
        options={frequencies}
        {...bind(ui, () => uiRef, 'frequency')}
      />
      <p role="status" className="text-sm text-muted">
        현재 주기: {frequencies.find(({ value }) => value === ui.frequency)?.label}
      </p>
    </div>
  );
}

export { SelectDocs };
