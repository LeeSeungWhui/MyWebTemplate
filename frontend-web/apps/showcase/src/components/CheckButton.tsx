/**
 * 파일명: src/components/CheckButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 눌림 상태를 안내하는 복수 선택 버튼
 */

import { Button } from './Button';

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
    </Button>
  );
}

export { CheckButton };
