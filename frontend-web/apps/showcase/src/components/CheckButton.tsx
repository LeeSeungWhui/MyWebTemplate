/**
 * 파일명: src/components/CheckButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 눌림 상태를 안내하는 복수 선택 버튼
 */

import { Button } from '@myweb/ui/Button';

type CheckButtonProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** @description Space·Enter로 전환할 수 있는 눌림 상태 버튼 */
function CheckButton({ label, checked, disabled, onChange }: CheckButtonProps) {
  return (
    <Button
      type="button"
      tone={checked ? 'primary' : 'secondary'}
      disabled={disabled}
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
    >
      {label}
      <span
        aria-hidden="true"
        className={`order-first grid size-3.5 shrink-0 place-items-center rounded-full border border-current ${checked ? 'after:h-2 after:w-1 after:-translate-y-px after:rotate-45 after:border-r-2 after:border-b-2 after:border-current' : ''}`}
      />
    </Button>
  );
}

export { CheckButton };
