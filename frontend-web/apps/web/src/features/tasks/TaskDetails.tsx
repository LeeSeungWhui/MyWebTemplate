/**
 * 파일명: src/features/tasks/TaskDetails.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 실재 업무 ID별 보호 상세 조회
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Skeleton } from '@myweb/ui/Skeleton';
import { useQuery } from '@tanstack/react-query';
import { getDataTemplateDetailApiV1DashboardDataIdGetOptions } from '../../lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../lib/api/generated/client';
import { taskAmountFormat } from './taskStatus';

/** @description 펼친 한 행의 제목과 독립적인 상세 조회·복구 상태 */
function TaskDetails({ client, dataId }: { client: Client; dataId: number }) {
  const details = useQuery(
    getDataTemplateDetailApiV1DashboardDataIdGetOptions({ client, path: { dataId } }),
  );
  if (details.isPending) return <Skeleton />;
  if (details.isError) {
    return (
      <div className="space-y-2">
        <Alert tone="error">업무 상세를 불러오지 못했습니다.</Alert>
        <Button type="button" tone="secondary" onClick={() => void details.refetch()}>
          상세 다시 불러오기
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2 text-sm text-muted">
      <p className="whitespace-pre-wrap wrap-anywhere break-keep">
        {details.data.result.description || '등록된 설명이 없습니다.'}
      </p>
      <p>금액: {taskAmountFormat.format(details.data.result.amount)}</p>
    </div>
  );
}

export { TaskDetails };
