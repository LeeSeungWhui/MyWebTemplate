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
    ({ link, core }) =>
      !link.username && !link.password && link.origin === core && link.pathname === '/reset-password',
  )
  .transform(({ link }) => new URLSearchParams(link.hash.slice(1)).getAll('token'))
  .pipe(zod.tuple([zod.string().regex(/^[A-Za-z0-9._~-]+$/)]))
  .transform(([token]) => token);

export function checkResetLink(link: string, core: string) {
  return resetLink.safeParse({ link, core });
}
