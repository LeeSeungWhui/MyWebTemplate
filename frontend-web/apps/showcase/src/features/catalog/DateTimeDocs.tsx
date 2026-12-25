/**
 * 파일명: src/features/catalog/DateTimeDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 네이티브 날짜·시간 필드를 함께 편집하는 일정 예제
 */

import { type JSX, useState } from 'react';
import { DateInput } from '../../components/DateInput.tsx';
import { TimeInput } from '../../components/TimeInput.tsx';

/**
 * @description 네이티브 날짜·시간 필드를 함께 편집하는 일정 예제
 * @returns 날짜·시간 입력과 선택 일정 안내
 * @throws 없음
 */
const DateTimeDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [dateValue, setDateValue] = useState('');
  const [timeValue, setTimeValue] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="grid gap-3 tablet:grid-cols-2">
      <DateInput id="catalog-date" label="예제 날짜" value={dateValue} onValueChange={setDateValue} />
      <TimeInput id="catalog-time" label="예제 시간" value={timeValue} onValueChange={setTimeValue} />
      <p className="text-sm text-muted tablet:col-span-2">
        선택한 일정: {dateValue || '날짜 미정'} · {timeValue || '시간 미정'}
      </p>
    </div>
  );
};

export { DateTimeDocs };
