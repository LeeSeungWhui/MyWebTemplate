/**
 * 파일명: src/components/ThemeToggle.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 시스템 설정 또는 명시적인 화면 테마를 고르는 제어 버튼 그룹
 */

import { Button } from './Button';

type Theme = 'light' | 'dark';

type ThemeToggleProps = {
  value?: Theme;
  onSelect: (next?: Theme) => void;
};

const choices = [
  { value: undefined, label: '자동' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
] as const;

/** @description 현재 선택을 알리고 시스템 설정으로 돌아갈 수 있는 테마 제어 그룹 */
function ThemeToggle({ value, onSelect }: ThemeToggleProps) {
  return (
    <fieldset className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1 whitespace-nowrap [&>button]:px-2.5 tablet:[&>button]:px-3">
      <legend className="sr-only">화면 테마</legend>
      {choices.map(({ value: next, label }) => (
        <Button
          key={label}
          type="button"
          tone="secondary"
          size="sm"
          aria-pressed={value === next}
          onClick={() => onSelect(next)}
        >
          {label}
        </Button>
      ))}
    </fieldset>
  );
}

export { ThemeToggle };
