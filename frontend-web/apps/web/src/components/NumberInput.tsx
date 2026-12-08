/**
 * 파일명: src/components/NumberInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 원문 초안 보존 숫자 입력
 */

import { Input, type InputProps } from './Input';

type NumberInputProps = InputProps & { type?: never; inputMode?: never };

/** @description 빈 값 및 소수 입력을 문자열로 유지하는 기본 숫자 컨트롤 */
function NumberInput(props: NumberInputProps) {
  return <Input {...props} type="number" inputMode="decimal" />;
}

export { NumberInput };
