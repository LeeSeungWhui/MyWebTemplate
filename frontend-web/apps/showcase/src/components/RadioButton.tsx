/**
 * 파일명: src/components/RadioButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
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
    <label className="relative inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-control bg-surface px-3.5 py-2 text-sm font-medium text-content shadow-xs transition-colors hover:border-accent/60 hover:bg-surface-subtle has-checked:border-accent has-checked:bg-accent-soft has-checked:font-semibold has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus has-disabled:cursor-not-allowed has-disabled:opacity-55">
      <input
        className="peer absolute inset-0 size-full opacity-0"
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
      />
      <span
        aria-hidden="true"
        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-control peer-checked:border-accent peer-checked:after:size-2 peer-checked:after:rounded-full peer-checked:after:bg-accent forced-colors:after:forced-color-adjust-none forced-colors:peer-checked:after:bg-[CanvasText]"
      />
      {label}
    </label>
  );
}

export { RadioButton };
