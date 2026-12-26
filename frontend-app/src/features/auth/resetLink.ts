/**
 * 파일명: src/features/auth/resetLink.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 재설정 메일 링크에서 일회용 토큰 추출
 */

import { z as zod } from 'zod';

const resetLink = zod
  .object({
    link: zod
      .string()
      .trim()
      .transform((value, context) => {
        try {
          return new URL(value);
        } catch {
          context.addIssue({ code: 'custom', message: '재설정 링크를 확인해 주세요.' });
          return zod.NEVER;
        }
      }),
    core: zod.string(),
  })
  .refine(
    ({ link, core }) => !link.username && !link.password && link.origin === core && link.pathname === '/reset-password',
  )
  .transform(({ link }) => new URLSearchParams(link.hash.slice(1)).getAll('token'))
  .pipe(zod.tuple([zod.string().regex(/^[A-Za-z0-9._~-]+$/)]))
  .transform(([token]) => token);

/**
 * @description 이 앱과 짝인 Core가 보낸 재설정 링크 검사
 * @param link - 사용자가 붙여 넣은 링크 전체
 * @param core - 허용하는 Core 주소
 * @returns 통과하면 프래그먼트의 토큰, 아니면 검사 실패
 * @throws 없음
 */
const checkResetLink = (link: string, core: string) => resetLink.safeParse({ link, core });

export { checkResetLink };
