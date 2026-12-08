/**
 * 파일명: src/components/RadioButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 그룹 내 단일 선택을 표시하는 네이티브 라디오
 */

type RadioButtonProps = {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
};

/** @description 네이티브 방향키와 포커스 동작을 유지하는 선택 버튼 */
function RadioButton({ name, value, label, checked, disabled, onChange }: RadioButtonProps) {
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-md border border-control bg-surface px-3 text-sm has-checked:border-accent has-checked:font-semibold has-checked:text-accent has-focus-visible:outline-2 has-disabled:opacity-60">
      <input
        className="sr-only"
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
      />
      {label}
    </label>
  );
}

export { RadioButton };
