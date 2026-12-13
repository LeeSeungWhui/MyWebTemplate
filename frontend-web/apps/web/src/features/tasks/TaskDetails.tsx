/**
 * 파일명: src/features/tasks/TaskDetails.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 실재 업무 ID별 보호 상세 조회
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Skeleton } from '@myweb/ui/Skeleton';
import type { JSX } from 'react';
import * as Api from '../../lib/api';
import { getDataTemplateDetailApiV1DashboardDataIdGetOptions } from '../../lib/api/generated/@tanstack/react-query.gen';
import { taskAmountFormat } from './taskAmountFormat';

/** 업무 상세 표시 계약 */
interface TaskDetailsProps {
  /** 상세를 조회할 업무 식별자 */
  dataId: number;
}

/**
 * @description 펼친 한 행의 설명과 금액을 독립 조회·복구
 * @param props - 상세 대상 업무 식별자
 * @returns 상세 값과 실패 복구를 제공하는 조회 영역
 * @throws 없음
 */
const TaskDetails = ({ dataId }: TaskDetailsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const detailQuery = Api.useGet(
    getDataTemplateDetailApiV1DashboardDataIdGetOptions,
    { path: { dataId } },
    { enabled: dataId > 0 },
  );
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

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-2 text-sm text-muted">
      {detailQuery.isPending ? <Skeleton /> : null}
      {detailQuery.isError ? (
        <div className="space-y-2">
          <Alert tone="error">업무 상세를 불러오지 못했습니다.</Alert>
          <Button type="button" tone="secondary" onClick={handleRetry}>
            상세 다시 불러오기
          </Button>
        </div>
      ) : null}
      {detailItem ? (
        <>
          <p className="whitespace-pre-wrap wrap-anywhere break-keep">
            {detailItem.description || '등록된 설명이 없습니다.'}
          </p>
          <p>금액: {taskAmountFormat.format(detailItem.amount)}</p>
        </>
      ) : null}
    </div>
  );
};

export type { TaskDetailsProps };
export { TaskDetails };
