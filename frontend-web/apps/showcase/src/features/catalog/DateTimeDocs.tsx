/**
 * 파일명: src/features/catalog/DateTimeDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 네이티브 날짜·시간 필드를 함께 편집하는 일정 예제
 */

import { DateInput } from '../../components/DateInput';
import { TimeInput } from '../../components/TimeInput';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 네이티브 날짜·시간 필드를 함께 편집하는 일정 예제 */
function DateTimeDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ date: '', time: '' }));
  return (
    <div className="grid gap-3 tablet:grid-cols-2">
      <DateInput id="catalog-date" label="예제 날짜" {...bind(ui, () => uiRef, 'date')} />
      <TimeInput id="catalog-time" label="예제 시간" {...bind(ui, () => uiRef, 'time')} />
      <p className="text-sm text-muted tablet:col-span-2">
        선택한 일정: {ui.date || '날짜 미정'} · {ui.time || '시간 미정'}
      </p>
    </div>
  );
}

export { DateTimeDocs };
