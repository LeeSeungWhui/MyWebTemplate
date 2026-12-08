/**
 * 파일명: src/features/auth/formPolicy.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 인증 화면의 공통 입력·안내 정책
 */

import { z } from '../../lib/schema';

const emailField = z
  .string()
  .trim()
  .max(254, '이메일은 254자 이하로 입력해 주세요.')
  .pipe(z.email('올바른 이메일 주소를 입력해 주세요.'));
const passwordField = z
  .string()
  .min(8, '비밀번호를 8자 이상 입력해 주세요.')
  .max(256, '비밀번호는 256자 이하로 입력해 주세요.');

/** @description 보안상 서버 원문이 아닌 상태별 사용자 안내 */
function authFailure(status: number | undefined, fallback: string): string {
  if (status === 429) return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  if (!status || status >= 500)
    return '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  return fallback;
}

/** @description 제출 검증 결과가 화면에 반영된 뒤 첫 번째 오류 필드로 이동 */
function focusInvalidField(formId: string): void {
  requestAnimationFrame(() =>
    document.getElementById(formId)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
  );
}

export { authFailure, emailField, focusInvalidField, passwordField };
