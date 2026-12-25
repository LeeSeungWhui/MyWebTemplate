/**
 * 파일명: tests/form/passwordLength.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 로그인·가입·재설정·변경이 같은 비밀번호 길이를 쓰는지 검증
 */

import { expect, test } from 'vitest';
import { loginValidation } from '../../src/features/auth/loginValidation.ts';
import { resetValidation } from '../../src/features/auth/resetValidation.ts';
import { signupValidation } from '../../src/features/auth/signupValidation.ts';
import { passwordValidation } from '../../src/features/settings/passwordValidation.ts';

/** @description 한 비밀번호를 각 화면의 나머지 정상 입력과 함께 검사하고 첫 안내 문구를 반환 */
const checkers = {
  login: (password: string) => loginValidation.safeParse({ username: 'a@b.co', password, rememberMe: false }),
  signup: (password: string) => signupValidation.safeParse({ userNm: '이름', emailTxt: 'a@b.co', password }),
  reset: (newPassword: string) => resetValidation.safeParse({ token: 'token', newPassword }),
  change: (newPassword: string) =>
    passwordValidation.safeParse({ currentPassword: 'old', newPassword, confirmation: newPassword }),
};

test.each([
  ['login', '비밀번호를', '비밀번호는'],
  ['signup', '비밀번호를', '비밀번호는'],
  ['reset', '비밀번호를', '비밀번호는'],
  ['change', '새 비밀번호를', '새 비밀번호는'],
] as const)('%s counts characters from 8 to 256 and keeps spaces', (screen, tooShort, tooLong) => {
  const check = checkers[screen];
  // One emoji is one character for the server, although it is two UTF-16 units here.
  for (const password of ['a'.repeat(8), ' 1234567', '😀'.repeat(8), 'a'.repeat(256), '😀'.repeat(256)]) {
    const result = check(password);
    expect(result.success, password).toBe(true);
    expect(Object.values(result.data ?? {})).toContain(password);
  }
  for (const password of ['', 'a'.repeat(7), '😀'.repeat(7)])
    expect(check(password).error?.issues[0]?.message).toBe(`${tooShort} 8자 이상 입력해 주세요.`);
  for (const password of ['a'.repeat(257), '😀'.repeat(257)])
    expect(check(password).error?.issues[0]?.message).toBe(`${tooLong} 256자 이하로 입력해 주세요.`);
});

test('the current password only needs 1 to 256 characters', () => {
  const check = (currentPassword: string) =>
    passwordValidation.safeParse({ currentPassword, newPassword: 'new-password', confirmation: 'new-password' });
  for (const password of ['1', ' ', '😀'.repeat(256)]) expect(check(password).success, password).toBe(true);
  expect(check('').error?.issues[0]?.message).toBe('현재 비밀번호를 입력해 주세요.');
  expect(check('😀'.repeat(257)).error?.issues[0]?.message).toBe('현재 비밀번호는 256자 이하로 입력해 주세요.');
});
