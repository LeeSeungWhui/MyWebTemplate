import { z as zod } from 'zod';

export const checkEmail = zod.string().trim().max(254).pipe(zod.email()).safeParse;
export const checkName = zod.string().trim().min(2).max(80).safeParse;
// Count characters like the API does: one emoji is one character, not two UTF-16 units.
export const checkPassword = zod.string().refine((value) => {
  const { length } = Array.from(value);
  return length >= 8 && length <= 256;
}).safeParse;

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
  insert_dt_desc: '최신순',
  insert_dt_asc: '오래된 순',
  task_amt_desc: '높은 금액순',
  task_amt_asc: '낮은 금액순',
  task_nm_asc: '제목 오름차순',
  task_nm_desc: '제목 내림차순',
};
// Amounts stay decimal strings end to end. A stored one may be longer than an input may be.
export function isAmount(value: unknown): value is string {
  return typeof value === 'string' && /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(value);
}
export function formatAmount(amount: string) {
  const [integral = ''] = amount.split('.');
  const sign = amount.startsWith('-') ? 1 : 0;
  const head = sign + ((integral.length - sign) % 3 || 3);
  return (
    integral.slice(0, head) +
    integral.slice(head).replace(/\d{3}/g, ',$&') +
    amount.slice(integral.length)
  );
}

// Search and task titles retain the original UTF-16 code-unit limits.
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
    taskSt: zod.enum(Object.keys(statuses) as (keyof typeof statuses)[]).or(zod.literal('')),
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
export const defaults: Filters = { q: '', taskSt: '', sort: 'insert_dt_desc', size: 20, page: 1 };
const pageNumber = zod
  .int()
  .transform((page) => Math.max(1, Math.min(100000, page)))
  .catch(1);
export function listPath(filters: Filters) {
  const page = pageNumber.parse(filters.page);
  const { q, taskSt, sort, size } = filters;
  if (
    typeof sort !== 'string' ||
    !Object.hasOwn(sorts, sort) ||
    typeof taskSt !== 'string' ||
    (taskSt !== '' && !Object.hasOwn(statuses, taskSt))
  )
    throw new Error('검색 조건을 다시 선택해 주세요.');
  const search = new URLSearchParams({ page: String(page), size: String(size), sort });
  if (q) search.set('q', q);
  if (taskSt) search.set('taskSt', taskSt);
  return `task?${search.toString()}`;
}

export const checkTitle = zod
  .string()
  .trim()
  .refine((value) => value.length >= 1 && value.length <= 200).safeParse;
export const checkAmount = zod
  .string()
  .trim()
  .regex(/^-?\d{1,30}(?:\.\d{1,20})?$/)
  .transform((value) => {
    const integral = value.replace(/^(-?)0+(?=\d)/, '$1');
    const amount = integral.includes('.') ? integral.replace(/\.?0+$/, '') : integral;
    return amount === '-0' ? '0' : amount;
  }).safeParse;
export type Draft = {
  taskNm: string;
  taskDesc: string;
  taskSt: keyof typeof statuses;
  tagJson: string[];
  taskAmt: string;
};
export function taskDraft(item?: Draft): Draft {
  if (!item) return { taskNm: '', taskDesc: '', taskSt: 'ready', taskAmt: '0', tagJson: [] };
  const { taskNm, taskDesc, taskSt, tagJson, taskAmt } = item;
  return { taskNm, taskDesc, taskSt, tagJson, taskAmt };
}
// Send only what this edit changed, so another device's newer values survive.
// Tags are display-only here and are never part of an update. The API trims a description.
// A failed save may still have been stored, so whatever it sent is sent again even when put back.
export function taskChanges(
  saved: Draft,
  draft: Draft,
  sent: Partial<Draft> = {},
): Partial<Omit<Draft, 'tagJson'>> {
  return {
    ...('taskNm' in sent || draft.taskNm !== saved.taskNm ? { taskNm: draft.taskNm } : {}),
    ...('taskDesc' in sent ||
    (draft.taskDesc !== saved.taskDesc && draft.taskDesc.trim() !== saved.taskDesc)
      ? { taskDesc: draft.taskDesc }
      : {}),
    ...('taskSt' in sent || draft.taskSt !== saved.taskSt ? { taskSt: draft.taskSt } : {}),
    ...('taskAmt' in sent || draft.taskAmt !== saved.taskAmt ? { taskAmt: draft.taskAmt } : {}),
  };
}
// The API returns UTC; a task registered after midnight belongs to the device's day.
export function taskDate(insertDt: string) {
  const date = new Date(insertDt);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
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
