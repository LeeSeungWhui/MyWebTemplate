/**
 * 파일명: src/components/TimeInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 시간를 입력하는 네이티브 제어 필드
 */

import { Input, type InputProps } from '@myweb/ui/Input';

type TimeInputProps = InputProps & { type?: never };

/** @description 시간 입력 의미와 본문 필드 검증 연결 */
function TimeInput(props: TimeInputProps) {
  return <Input {...props} type="time" />;
}

export { TimeInput };
