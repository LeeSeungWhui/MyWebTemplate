/**
 * 파일명: src/features/tasks/readTaskQuery.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 목록 URL과 캐시 키에 공통으로 쓰는 검색 조건
 */

import { readObject } from '../../lib/api/readObject';
import { trimTaskSearch } from './trimTaskSearch';

/** 검색·페이지 이동·정렬에 허용한 값 */
interface TaskQuery {
  /** 검색어 */
  q?: string | null;
  /** 진행 상태 */
  statCd?: string | null;
  /** 페이지 번호 */
  page?: number | null;
  /** 페이지 크기 */
  size?: number | null;
  /** 정렬 기준 */
  sort?: string | null;
}

/**
 * @description 검색 조건만 복사하고 미지정 값 생략
 * @param value - 조회 입력 또는 SSR 검색 조건
 * @returns 직렬화할 검색 조건
 * @throws 유효하지 않은 검색 조건 거절
 */
const readTaskQuery = (value: unknown): TaskQuery => {
  const input = readObject(value);
  const { q: keyword, statCd, page, size, sort } = input;
  if (
    (keyword != null && typeof keyword !== 'string') ||
    'status' in input ||
    (statCd != null && typeof statCd !== 'string') ||
    (sort != null && typeof sort !== 'string')
  )
    throw new Error('Invalid search');
  if (
    (page != null && (typeof page !== 'number' || !Number.isSafeInteger(page))) ||
    (size != null && (typeof size !== 'number' || !Number.isSafeInteger(size)))
  )
    throw new Error('Invalid pagination');
  const queryObj: TaskQuery = {};
  if (keyword !== undefined) queryObj.q = keyword;
  if (statCd !== undefined) queryObj.statCd = statCd;
  if (page !== undefined) queryObj.page = page;
  if (size !== undefined) queryObj.size = size;
  if (sort !== undefined) queryObj.sort = sort === null ? null : trimTaskSearch(sort).toLowerCase();
  if (queryObj.sort === 'title_asc' || queryObj.sort === 'title_desc') throw new Error('Invalid sort');
  return queryObj;
};

export type { TaskQuery };
export { readTaskQuery };
