/**
 * 파일명: src/features/tasks/acceptStats.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 통계와 상태별 수치의 허용값 판정
 */

import type { HttpReply } from '../../lib/api/client';
import { readObject } from '../../lib/api/readObject';
import { readSuccess, type Success } from '../../lib/api/readSuccess';
import type { Task } from './readTask';

/** 대시보드의 업무 통계 */
interface TaskStats
  extends Success<{
    totalCount: number;
    totalAmount: number;
    statusSummaryList: { statCd: Task['statCd']; count: number; amountSum: number }[];
  }> {}

/**
 * @description 전체와 상태별 통계 수치 판정
 * @param reply - 조회 응답
 * @returns 승인한 업무 통계
 * @throws 잘못된 통계 거절
 */
const acceptStats = (reply: HttpReply): TaskStats => {
  const envelope = readSuccess(reply);
  const { totalCount, totalAmount, statusSummaryList } = envelope.result;
  if (
    typeof totalCount !== 'number' ||
    !Number.isSafeInteger(totalCount) ||
    totalCount < 0 ||
    typeof totalAmount !== 'number' ||
    !Number.isFinite(totalAmount) ||
    !Array.isArray(statusSummaryList)
  )
    throw new Error('Invalid task stats');
  return {
    ...envelope,
    result: {
      totalCount,
      totalAmount,
      statusSummaryList: statusSummaryList.map((summary) => {
        const row = readObject(summary);
        const { statCd, count, amountSum } = row;
        if (
          'status' in row ||
          (statCd !== 'ready' &&
            statCd !== 'pending' &&
            statCd !== 'running' &&
            statCd !== 'done' &&
            statCd !== 'failed')
        )
          throw new Error('Invalid task status');
        if (
          typeof count !== 'number' ||
          !Number.isSafeInteger(count) ||
          count < 0 ||
          typeof amountSum !== 'number' ||
          !Number.isFinite(amountSum)
        )
          throw new Error('Invalid summary');
        return { statCd, count, amountSum };
      }),
    },
  };
};

export type { TaskStats };
export { acceptStats };
