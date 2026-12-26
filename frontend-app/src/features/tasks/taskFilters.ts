/**
 * 파일명: src/features/tasks/taskFilters.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 목록의 조회 조건과 요청 경로
 */

import { z as zod } from 'zod';
import { statuses } from './taskStatus.ts';

const sorts = {
  insert_dt_desc: '최신순',
  insert_dt_asc: '오래된 순',
  task_amt_desc: '높은 금액순',
  task_amt_asc: '낮은 금액순',
  task_nm_asc: '제목 오름차순',
  task_nm_desc: '제목 내림차순',
};

// 검색어 한도는 앱의 규칙이며 UTF-16 단위로 센다.
const searchTerm = zod
  .string()
  .transform((value) => {
    // Backend가 공백으로 보는 문자와 같다. 구분 문자 네 개(U+001C–001F)도 포함한다.
    const space = (ch: string) => /\p{White_Space}/u.test(ch) || (ch >= '\u001c' && ch <= '\u001f');
    let start = 0;
    let end = value.length;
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

/** 새 조건은 항상 첫 쪽부터 조회한다. */
const checkFilters = filters.safeParse;

type Filters = zod.infer<typeof filters>;

const defaults: Filters = { q: '', taskSt: '', sort: 'insert_dt_desc', size: 20, page: 1 };
const pageNumber = zod
  .int()
  .transform((page) => Math.max(1, Math.min(100000, page)))
  .catch(1);

/**
 * @description 조회 조건의 목록 요청 경로
 * @param filters - 적용할 조회 조건
 * @returns 쿼리를 붙인 task 경로
 * @throws 지원하지 않는 상태나 정렬이면 TypeError
 */
const listPath = (filters: Filters) => {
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
};

export type { Filters };
export { checkFilters, defaults, listPath, sorts };
