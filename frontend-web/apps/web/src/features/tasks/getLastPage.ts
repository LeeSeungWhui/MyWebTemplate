/**
 * 파일명: src/features/tasks/getLastPage.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 목록의 마지막 쪽 계산
 */

import type { TaskList } from './acceptTasks.ts';

/**
 * @description 로더와 화면이 범위 초과를 같은 기준으로 판정할 마지막 쪽
 * @param listMetaObj - 서버가 확정한 전체 건수와 쪽 크기
 * @returns 업무가 없어도 1 이상인 마지막 쪽
 * @throws 없음
 */
const getLastPage = (listMetaObj: TaskList['result']['listMetaObj']): number =>
  Math.max(1, Math.ceil(listMetaObj.totalCount / listMetaObj.size));

export { getLastPage };
