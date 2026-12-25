/**
 * 파일명: src/components/Radiobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 접근 가능한 라디오 그룹과 옵션 구성
 */

import { fieldDescription } from '@myweb/ui/fieldDescription';
import { validationDescriptionContext } from '@myweb/ui/form';
import { type JSX, type Ref, useContext } from 'react';
import { RadioButton } from './controls/RadioButton.tsx';

/** 라디오 선택지 계약 */
interface RadioOption {
  /** 선택 값 */
  value: string;
  /** 화면 표시 이름 */
  label: string;
  /** 선택 차단 여부 */
  disabled?: boolean;
}

/** 라디오 그룹 계약 */
interface RadioboxProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 그룹 식별자 */
  id?: string;
  /** 그룹 이름 */
  name: string;
  /** 그룹 제목 */
  label: string;
  /** 선택 값 */
  value: string;
  /** 선택지 목록 */
  options: readonly RadioOption[];
  /** 필드 오류 문구 */
  error?: string;
  /** 접근성 설명 식별자 */
  describedBy?: string;
  /** 선택 값 변경 처리 */
  onChange: (value: string) => void;
  /** 포커스 이탈 처리 */
  onBlur?: () => void;
}

/**
 * @description 키보드 단일 선택 그룹과 라디오 옵션 배치
 * @param props - 그룹·선택지·오류·변경 처리
 * @returns 필드셋으로 묶인 라디오 그룹
 * @throws 없음
 */
const Radiobox = ({
  ref,
  id,
  name,
  label,
  value,
  options,
  error,
  describedBy,
  onChange,
  onBlur,
}: RadioboxProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const focusOption =
    options.find((option) => !option.disabled && option.value === value) ?? options.find((option) => !option.disabled);
  const errorId = id ? `${id}-error` : undefined;
  const descriptionId = id ? fieldDescription(id, error, describedBy) : describedBy;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */
  const isDescriptionOnly = useContext(validationDescriptionContext);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-sm font-medium text-content">{label}</legend>
      {options.map((option) => (
        <RadioButton
          key={option.value}
          id={id ? `${id}-${option.value}` : undefined}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={descriptionId}
          ref={option === focusOption ? ref : undefined}
          value={option.value}
          label={option.label}
          checked={value === option.value}
          disabled={option.disabled}
          onChange={onChange}
          onBlur={onBlur}
        />
      ))}
      {error && (
        <p
          id={errorId}
          role={isDescriptionOnly ? undefined : 'alert'}
          hidden={isDescriptionOnly}
          className="text-xs font-medium text-danger wrap-break-word break-keep"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
};

export { Radiobox };
