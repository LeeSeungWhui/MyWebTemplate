/**
 * 파일명: src/features/tasks/acceptTasks.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 목록과 페이지 메타데이터의 필수값 판정
 */

import type { HttpReply, RequestParts } from '../../lib/api/client';
import { readObject } from '../../lib/api/readObject';
import { readSuccess, type Success } from '../../lib/api/readSuccess';
import { readTask, type Task } from './readTask';

/** 목록 화면과 SSR이 공유하는 값 */
interface TaskList
  extends Success<{
    dataTemplateList: Task[];
    listMetaObj: { page: number; size: number; sort: string; q: string; statCd: string; totalCount: number };
  }> {
  /** 서버가 반환한 건수 */
  count: number;
}

/**
 * @description 업무별 허용 속성과 목록 정보 추출
 * @param reply - 조회 응답
 * @param request - 조회 또는 복원에 사용할 검색 조건
 * @returns 검증한 목록과 페이지 정보
 * @throws 필수 속성·페이지·건수·정렬 오류
 */
const acceptTasks = (reply: HttpReply, request: RequestParts): TaskList => {
  const envelope = readSuccess(reply);
  const { count } = readObject(reply.payload);
  const { dataTemplateList, listMetaObj } = envelope.result;
  const metadata = readObject(listMetaObj);
  const { page, size, sort, q: keyword, statCd, totalCount } = metadata;
  if (!Array.isArray(dataTemplateList) || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0)
    throw new Error('Invalid task list');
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
    'status' in metadata ||
    typeof statCd !== 'string' ||
    statCd !== (request.query?.statCd ?? '')
  )
    throw new Error('Invalid task metadata');
  const requestedSort = request.query?.sort ?? '';
  const expectedSort = /^(?:reg_dt|amt|data_nm)_(?:desc|asc)$/.test(requestedSort) ? requestedSort : 'reg_dt_desc';
  if (sort !== expectedSort) throw new Error('Invalid sort');
  return {
    ...envelope,
    count,
    result: {
      dataTemplateList: dataTemplateList.map(readTask),
      listMetaObj: { page, size, sort, q: keyword, statCd, totalCount },
    },
  };
};

export type { TaskList };
export { acceptTasks };
