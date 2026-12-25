/**
 * 파일명: src/components/ThemeToggle.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 시스템 설정 또는 명시적인 화면 테마를 고르는 제어 버튼 그룹
 */

import type { JSX } from 'react';
import { Button } from './Button.tsx';

const choiceList: { value?: 'light' | 'dark'; label: string }[] = [
  { value: undefined, label: '자동' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
];

/** 테마 선택 계약 */
interface ThemeToggleProps {
  /** 현재 선택된 테마 */
  value?: 'light' | 'dark';
  /** 좁은 헤더용 간격 */
  compact?: boolean;
  /** 테마 선택 처리 */
  onSelect: (nextTheme?: 'light' | 'dark') => void;
}

/**
 * @description 현재 선택을 알리고 시스템 설정으로 돌아갈 수 있는 테마 제어 그룹
 * @param props - 현재 테마와 선택 처리
 * @returns 라디오처럼 동작하는 테마 버튼 그룹
 * @throws 없음
 */
const ThemeToggle = ({ value, compact = false, onSelect }: ThemeToggleProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <fieldset
      className={`inline-flex items-center rounded-lg border border-line bg-surface-subtle p-1 whitespace-nowrap ${compact ? 'gap-0.5' : 'gap-1'}`}
    >
      <legend className="sr-only">화면 테마</legend>
      {choiceList.map(({ value: choiceValue, label }) => (
        <Button
          key={label}
          type="button"
          aria-pressed={value === choiceValue}
          tone={compact ? 'choice' : 'secondary'}
          size="segment"
          onClick={() => onSelect(choiceValue)}
        >
          {label}
        </Button>
      ))}
    </fieldset>
  );
};

export type { ThemeToggleProps };
export { ThemeToggle };
