/**
 * 파일명: src/features/tasks/acceptTasks.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 목록과 페이지 메타데이터의 필수값 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readObject } from '../../lib/api/readObject.ts';
import { readSuccess, type Success } from '../../lib/api/readSuccess.ts';
import { readTask, type Task } from './readTask.ts';
import type { TaskQuery } from './readTaskQuery.ts';

/** 목록 화면과 SSR이 공유하는 값 */
interface TaskList
  extends Success<{
    taskList: Task[];
    listMetaObj: { page: number; size: number; sort: string; q: string; taskSt: string; totalCount: number };
  }> {}

/**
 * @description 업무별 허용 속성과 목록 정보 추출
 * @param reply - 조회 응답
 * @param request - 조회 또는 복원에 사용할 검색 조건
 * @returns 검증한 목록과 페이지 정보
 * @throws 필수 속성·페이지·건수·정렬 오류
 */
const acceptTasks = (reply: HttpReply, request: { query?: TaskQuery }): TaskList => {
  const envelope = readSuccess(reply);
  const { taskList, listMetaObj } = envelope.result;
  const { page, size, sort, q: keyword, taskSt, totalCount } = readObject(listMetaObj);
  if (!Array.isArray(taskList)) throw new Error('Invalid task list');
  if (
    typeof page !== 'number' ||
    !Number.isSafeInteger(page) ||
    page <= 0 ||
    typeof size !== 'number' ||
    !Number.isSafeInteger(size) ||
    size <= 0
  )
    throw new Error('Invalid page');
  if (
    typeof totalCount !== 'number' ||
    !Number.isSafeInteger(totalCount) ||
    totalCount < 0 ||
    typeof keyword !== 'string' ||
    typeof taskSt !== 'string' ||
    taskSt !== (request.query?.taskSt ?? '')
  )
    throw new Error('Invalid task metadata');
  if (sort !== (request.query?.sort || 'insert_dt_desc')) throw new Error('Invalid sort');
  return {
    ...envelope,
    result: {
      taskList: taskList.map(readTask),
      listMetaObj: { page, size, sort, q: keyword, taskSt, totalCount },
    },
  };
};

export type { TaskList };
export { acceptTasks };
