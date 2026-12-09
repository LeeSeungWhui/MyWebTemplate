/**
 * 파일명: src/components/DateInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 날짜를 입력하는 네이티브 제어 필드
 */

import { Input, type InputProps } from '@myweb/ui/Input';

type DateInputProps = InputProps & { type?: never };

/** @description 날짜 입력 의미와 본문 필드 검증 연결 */
function DateInput(props: DateInputProps) {
  return <Input {...props} type="date" />;
}

export { DateInput };
