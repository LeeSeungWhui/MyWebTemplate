/**
 * 파일명: src/features/catalog/SelectDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 제어형 네이티브 선택과 사용할 수 없는 옵션의 예제
 */

import { Select } from '@myweb/ui/Select';
import { type JSX, useState } from 'react';

/** 주기 선택지 계약 */
interface FrequencyOption {
  /** 주기 값 */
  value: string;
  /** 화면 표시 이름 */
  label: string;
  /** 선택 차단 여부 */
  disabled?: boolean;
}

const FREQUENCY_OPTION_LIST: readonly FrequencyOption[] = [
  { value: 'daily', label: '매일' },
  { value: 'weekly', label: '매주' },
  { value: 'monthly', label: '매월 (미지원)', disabled: true },
];

/**
 * @description 제어형 네이티브 선택과 사용할 수 없는 옵션의 예제
 * @returns 주기 선택과 현재 값 안내
 * @throws 없음
 */
const SelectDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [frequencyValue, setFrequencyValue] = useState('weekly');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-2">
      <Select
        id="doc-frequency"
        label="요약 알림 주기"
        options={FREQUENCY_OPTION_LIST}
        value={frequencyValue}
        onValueChange={setFrequencyValue}
      />
      <p role="status" className="text-sm text-muted">
        현재 주기: {FREQUENCY_OPTION_LIST.find((option) => option.value === frequencyValue)?.label}
      </p>
    </div>
  );
};

export { SelectDocs };
