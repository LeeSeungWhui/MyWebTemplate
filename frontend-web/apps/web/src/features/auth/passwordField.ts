/**
 * 파일명: src/features/auth/passwordField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 가입·로그인·재설정·변경 화면이 함께 쓰는 비밀번호 길이 검사
 */

import { zod } from '../../lib/schema.ts';

/**
 * @description 이모지도 서버처럼 한 글자로 세어 8–256자인지 검사하고 공백을 포함한 입력을 그대로 유지
 * @param label - 안내 문구에 쓸 입력 이름
 * @returns 비밀번호 문자열 스키마
 * @throws 없음
 */
const passwordField = (label: '비밀번호' | '새 비밀번호'): zod.ZodString =>
  zod
    .string()
    .refine((password) => [...password].length >= 8, `${label}를 8자 이상 입력해 주세요.`)
    .refine((password) => [...password].length <= 256, `${label}는 256자 이하로 입력해 주세요.`);

export { passwordField };
