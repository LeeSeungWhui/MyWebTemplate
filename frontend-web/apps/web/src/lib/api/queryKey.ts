/**
 * 파일명: src/lib/api/queryKey.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 조회·복원·무효화가 공유하는 순수 조회 키
 */

import type { GET_SESSION } from '../../features/auth/authOperations.ts';
import type { GET_PROFILE } from '../../features/settings/profileOperations.ts';
import { readTaskPath, type TaskPath } from '../../features/tasks/readTaskPath.ts';
import { readTaskQuery, type TaskQuery } from '../../features/tasks/readTaskQuery.ts';
import { type GET_STATS, GET_TASK, LIST_TASKS } from '../../features/tasks/taskOperations.ts';

/** 승인된 조회 작업 */
interface ReadOperation {
  /** 구조로 직렬화할 작업 */
  operation: typeof GET_SESSION | typeof GET_PROFILE | typeof GET_STATS | typeof GET_TASK | typeof LIST_TASKS;
}

/** 조회 키의 선택 인자 */
interface QueryArguments {
  /** 목록 조건 */
  query?: TaskQuery;
  /** 상세 경로 */
  path?: TaskPath;
}

/**
 * @description 조회 작업과 승인된 인자만 포함한 독립 캐시 키 구성
 * @param operation - 조회 작업
 * @param request - 조회 조건 또는 경로
 * @returns 전체 작업 접두 또는 개별 조회 키
 * @throws 검색 조건이나 경로가 유효하지 않은 경우 거절
 */
const queryKey = (
  operation: ReadOperation['operation'],
  request?: QueryArguments,
): readonly [ReadOperation['operation'], QueryArguments?] => {
  if (operation === LIST_TASKS && request?.query !== undefined)
    return [operation, { query: readTaskQuery(request.query) }];
  if (operation === GET_TASK && request?.path !== undefined) return [operation, { path: readTaskPath(request.path) }];
  return [operation];
};

export type { QueryArguments, ReadOperation };
export { queryKey };
