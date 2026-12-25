/**
 * 파일명: src/features/tasks/TaskDetails.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 실재 업무 ID별 보호 상세 조회
 */

import { Button } from '@myweb/ui/Button';
import { Skeleton } from '@myweb/ui/Skeleton';
import { type JSX, useEffect } from 'react';
import { GET_TASK } from '../../features/tasks/taskOperations.ts';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';
import { formatDecimal } from '../../lib/formatDecimal.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';

/** 업무 상세 표시 계약 */
interface TaskDetailsProps {
  /** 상세를 조회할 업무 식별자 */
  taskId: number;
  /** 같은 업무의 수정 창이 열려 조회 오류를 대신 표시하는지 여부 */
  isEditing: boolean;
  /** 상세 조회 중 삭제된 업무와 서버 안내 전달 */
  onMissing: (taskId: number, message: string) => void;
}

/**
 * @description 펼친 한 행의 설명과 금액을 독립 조회·복구
 * @param props - 상세 대상 업무 식별자와 수정 창 표시 여부
 * @returns 상세 값과 실패 복구를 제공하는 조회 영역
 * @throws 없음
 */
const TaskDetails = ({ taskId, isEditing, onMissing }: TaskDetailsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const detailQuery = Api.useGet(GET_TASK, { path: { taskId } }, { enabled: taskId > 0, inlineError: true });
  const detailItem = detailQuery.data?.result;

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 실패한 상세 조회를 다시 요청
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = (): void => {
    void detailQuery.refetch();
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 상세 조회 중 삭제된 업무를 목록에서 제외하고 서버 안내 유지 */
  useEffect(() => {
    if (!detailQuery.isError) return;
    if (extractApiError(detailQuery.error).code === 'TASK_404_NOT_FOUND')
      onMissing(taskId, describeApiError(detailQuery.error));
  }, [taskId, detailQuery.error, detailQuery.isError, onMissing]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-2 text-sm text-muted">
      {detailQuery.isPending ? <Skeleton /> : null}
      {detailQuery.isError && !isEditing ? (
        <div className="space-y-2">
          <ErrorAlert message={describeApiError(detailQuery.error)} />
          <Button type="button" tone="secondary" onClick={handleRetry}>
            상세 다시 불러오기
          </Button>
        </div>
      ) : null}
      {detailItem ? (
        <>
          <p className="whitespace-pre-wrap wrap-anywhere break-keep">
            {detailItem.taskDesc || '등록된 설명이 없습니다.'}
          </p>
          <p className="wrap-anywhere">금액: {formatDecimal(detailItem.taskAmt)}</p>
        </>
      ) : null}
    </div>
  );
};

export type { TaskDetailsProps };
export { TaskDetails };
