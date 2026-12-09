/**
 * 파일명: src/components/Radiobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 접근 가능한 라디오 그룹과 옵션 구성
 */

import { RadioButton } from './RadioButton';

type RadioOption = { value: string; label: string; disabled?: boolean };
type RadioboxProps = {
  name: string;
  label: string;
  value: string;
  options: readonly RadioOption[];
  onChange: (value: string) => void;
};

/** @description 키보드 단일 선택 그룹과 라디오 옵션 배치 */
function Radiobox({ name, label, value, options, onChange }: RadioboxProps) {
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-sm font-medium text-content">{label}</legend>
      {options.map((option) => (
        <RadioButton
          key={option.value}
          name={name}
          value={option.value}
          label={option.label}
          checked={value === option.value}
          disabled={option.disabled}
          onChange={onChange}
        />
      ))}
    </fieldset>
  );
}

export { Radiobox };
