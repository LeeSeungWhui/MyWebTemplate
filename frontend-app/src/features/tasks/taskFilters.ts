import { z as zod } from 'zod';
import { statuses } from './taskStatus.ts';

export const sorts = {
  insert_dt_desc: '최신순',
  insert_dt_asc: '오래된 순',
  task_amt_desc: '높은 금액순',
  task_amt_asc: '낮은 금액순',
  task_nm_asc: '제목 오름차순',
  task_nm_desc: '제목 내림차순',
};

// The search limit is the App's own and stays in UTF-16 units.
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
    throw new TypeError('unknown task filter');
  const search = new URLSearchParams({ page: String(page), size: String(size), sort });
  if (q) search.set('q', q);
  if (taskSt) search.set('taskSt', taskSt);
  return `task?${search.toString()}`;
}
