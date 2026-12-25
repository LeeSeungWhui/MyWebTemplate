/**
 * 파일명: src/features/tasks/acceptStats.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 통계와 상태별 수치의 허용값 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readObject } from '../../lib/api/readObject.ts';
import { readSuccess, type Success } from '../../lib/api/readSuccess.ts';
import type { Task } from './readTask.ts';

/** 대시보드의 업무 통계 */
interface TaskStats
  extends Success<{
    totalCount: number;
    totalTaskAmt: number;
    taskStSummaryList: { taskSt: Task['taskSt']; taskCnt: number; taskAmtSum: number }[];
  }> {}

/**
 * @description 전체와 상태별 통계 수치 판정
 * @param reply - 조회 응답
 * @returns 승인한 업무 통계
 * @throws 잘못된 통계 거절
 */
const acceptStats = (reply: HttpReply): TaskStats => {
  const envelope = readSuccess(reply);
  const { totalCount, totalTaskAmt, taskStSummaryList } = envelope.result;
  if (
    typeof totalCount !== 'number' ||
    !Number.isSafeInteger(totalCount) ||
    totalCount < 0 ||
    typeof totalTaskAmt !== 'number' ||
    !Number.isFinite(totalTaskAmt) ||
    !Array.isArray(taskStSummaryList)
  )
    throw new Error('Invalid task stats');
  return {
    ...envelope,
    result: {
      totalCount,
      totalTaskAmt,
      taskStSummaryList: taskStSummaryList.map((summary) => {
        const { taskSt, taskCnt, taskAmtSum } = readObject(summary);
        if (
          taskSt !== 'ready' &&
          taskSt !== 'pending' &&
          taskSt !== 'running' &&
          taskSt !== 'done' &&
          taskSt !== 'failed'
        )
          throw new Error('Invalid task status');
        if (
          typeof taskCnt !== 'number' ||
          !Number.isSafeInteger(taskCnt) ||
          taskCnt < 0 ||
          typeof taskAmtSum !== 'number' ||
          !Number.isFinite(taskAmtSum)
        )
          throw new Error('Invalid summary');
        return { taskSt, taskCnt, taskAmtSum };
      }),
    },
  };
};

export type { TaskStats };
export { acceptStats };
