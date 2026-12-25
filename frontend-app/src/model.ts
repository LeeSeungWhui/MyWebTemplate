import { z as zod } from 'zod';

export const checkEmail = zod.string().trim().max(254).pipe(zod.email()).safeParse;
export const checkName = zod.string().trim().min(2).max(80).safeParse;
export const checkPassword = zod.string().min(8).max(256).safeParse;
// Login, search and task titles retain the original UTF-16 code-unit limits.
export const checkLoginPassword = zod
  .string()
  .refine((value) => value.length >= 8 && value.length <= 4096).safeParse;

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
  .transform(({ link }) => {
    const fragment = new URLSearchParams(link.hash.slice(1));
    return (fragment.has('token') ? fragment : link.searchParams).getAll('token');
  })
  .pipe(zod.tuple([zod.string().regex(/^[A-Za-z0-9._~-]+$/)]))
  .transform(([token]) => token);

export function checkResetLink(link: string, core: string) {
  return resetLink.safeParse({ link, core });
}
export function securityPage(core: string) {
  return `${core}/dashboard/settings?tab=security`;
}
export type Destination = 'dashboard' | 'tasks' | 'settings';
export function afterLogin(target: unknown): Destination {
  return target === 'tasks' || target === 'settings' ? target : 'dashboard';
}
export type Mode = 'auto' | 'light' | 'dark';
export function themeMode(value: unknown): Mode {
  return value === 'dark' || value === 'light' ? value : 'auto';
}
export const statuses = {
  ready: '준비',
  pending: '대기',
  running: '진행 중',
  done: '완료',
  failed: '실패',
};
export const sorts = {
  reg_dt_desc: '최신순',
  reg_dt_asc: '오래된 순',
  amt_desc: '높은 금액순',
  amt_asc: '낮은 금액순',
  data_nm_asc: '제목 오름차순',
  data_nm_desc: '제목 내림차순',
};
export const amountFormat = new Intl.NumberFormat('ko-KR', { maximumSignificantDigits: 21 });

const searchTerm = zod
  .string()
  .transform((value) => {
    // Match the API's Unicode whitespace, including the four record separators.
    const space = (ch: string) => /\p{White_Space}/u.test(ch) || (ch >= '\u001c' && ch <= '\u001f');
    let start = 0,
      end = value.length;
    while (start < end && space(value.charAt(start))) start++;
    while (end > start && space(value.charAt(end - 1))) end--;
    return value.slice(start, end);
  })
  .refine((value) => value.length <= 100);
const filters = zod
  .object({
    q: searchTerm,
    statCd: zod.enum(Object.keys(statuses) as (keyof typeof statuses)[]).or(zod.literal('')),
    page: zod.number().optional(),
    sort: zod.enum(Object.keys(sorts) as (keyof typeof sorts)[]),
    size: zod
      .number()
      .refine(Number.isInteger)
      .transform((size) => Math.max(1, Math.min(50, size)))
      .catch(20),
  })
  .strict()
  .transform((values) => ({ ...values, page: 1 }));
export const checkFilters = filters.safeParse;
export type Filters = zod.infer<typeof filters>;
export const defaults: Filters = { q: '', statCd: '', sort: 'reg_dt_desc', size: 20, page: 1 };
const pageNumber = zod
  .int()
  .transform((page) => Math.max(1, Math.min(100000, page)))
  .catch(1);
export function listPath(filters: Filters) {
  const page = pageNumber.parse(filters.page);
  const { q, statCd, sort, size } = filters;
  if (
    'status' in filters ||
    typeof sort !== 'string' ||
    !Object.hasOwn(sorts, sort) ||
    typeof statCd !== 'string' ||
    (statCd !== '' && !Object.hasOwn(statuses, statCd))
  )
    throw new Error('검색 조건을 다시 선택해 주세요.');
  const search = new URLSearchParams({ page: String(page), size: String(size), sort });
  if (q) search.set('q', q);
  if (statCd) search.set('statCd', statCd);
  return `dashboard?${search.toString()}`;
}

export const checkTitle = zod
  .string()
  .trim()
  .refine((value) => value.length >= 1 && value.length <= 200).safeParse;
export const checkAmount = zod.string().trim().min(1).pipe(zod.coerce.number()).safeParse;
export type Draft = {
  dataNm: string;
  dataDesc: string;
  statCd: keyof typeof statuses;
  tagJson: string | string[];
  amt: string;
};
export function taskDraft(item?: Omit<Draft, 'amt'> & { amt: number }): Draft {
  if (!item) return { dataNm: '', dataDesc: '', statCd: 'ready', amt: '0', tagJson: [] };
  const { dataNm, dataDesc, statCd, tagJson, amt } = item;
  return { dataNm, dataDesc, statCd, tagJson, amt: String(amt) };
}
export type Preferences = { emailNotifyYn: boolean; smsNotifyYn: boolean; pushNotifyYn: boolean };
export function preferences({ emailNotifyYn, smsNotifyYn, pushNotifyYn }: Preferences): Preferences {
  return { emailNotifyYn, smsNotifyYn, pushNotifyYn };
}

// Only the latest request may publish rows, errors or page corrections.
export class Latest {
  private controller?: AbortController;
  start() {
    this.controller?.abort();
    this.controller = new AbortController();
    return this.controller.signal;
  }
  cancel() {
    this.controller?.abort();
  }
}
export class Attempt {
  private key?: string;
  edit() {
    this.key = undefined;
  }
  id(create: () => string) {
    return (this.key ??= create());
  }
}
