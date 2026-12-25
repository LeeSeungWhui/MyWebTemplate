/**
 * 파일명: src/features/tasks/TaskUpdateEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 수정 대상 업무의 재조회와 편집 대화상자 연결
 */

import { Button } from '@myweb/ui/Button';
import { Modal } from '@myweb/ui/Modal';
import { Skeleton } from '@myweb/ui/Skeleton';
import { type JSX, useEffect } from 'react';
import * as Api from '../../api/index.ts';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';
import { TaskEditor } from './TaskEditor.tsx';
import { GET_TASK } from './taskOperations.ts';

/** 업무 수정 대화상자 계약 */
interface TaskUpdateEditorProps {
  /** 저장값을 상세 캐시에 반영할 요청 문맥 */
  context: ApiRouteContext;
  /** 수정할 업무 식별자 */
  taskId: number;
  /** 대화상자 닫기 요청 */
  onClose: () => void;
  /** 접근할 수 없는 대상이 삭제된 경우 목록 갱신 */
  onMissing: (taskId: number, message: string) => void;
  /** 저장 성공 뒤 상위 목록 동기화 */
  onSaved: (taskId: number, isNew: boolean) => void;
}

/**
 * @description 편집 대상 재조회 후 초기화하거나 로딩·실패 복구 모달 제공
 * @param props - 요청 문맥, 수정 대상, 닫기 요청, 저장 완료 통지
 * @returns 대상 업무 편집 또는 복구 대화상자
 * @throws 없음
 */
const TaskUpdateEditor = ({ context, taskId, onClose, onMissing, onSaved }: TaskUpdateEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const detailQuery = Api.useGet(GET_TASK, { path: { taskId } }, { inlineError: true });
  const detailItem = detailQuery.data?.result;

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 실패한 편집 대상 조회를 다시 요청
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = (): void => {
    void detailQuery.refetch();
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 편집 전에 삭제된 대상은 재시도하는 대신 목록으로 복귀 */
  useEffect(() => {
    if (!detailQuery.isError) return;
    if (extractApiError(detailQuery.error).code === 'TASK_404_NOT_FOUND')
      onMissing(taskId, describeApiError(detailQuery.error));
  }, [taskId, detailQuery.error, detailQuery.isError, onMissing]);

  /* 7. 렌더링 ===================================================================================================================== */
  if (detailItem)
    return (
      <TaskEditor
        context={context}
        initial={detailItem}
        loadErrorMessage={detailQuery.isError ? describeApiError(detailQuery.error) : ''}
        onClose={onClose}
        onMissing={onMissing}
        onSaved={onSaved}
      />
    );
  return (
    <Modal open title="업무 수정" closeOnBackdrop={false} onClose={onClose}>
      {detailQuery.isPending ? (
        <div role="status" className="grid gap-3 text-sm text-muted">
          편집할 업무를 불러오는 중입니다.
          <Skeleton />
        </div>
      ) : null}
      {detailQuery.isError ? (
        <div className="space-y-3">
          <ErrorAlert message={describeApiError(detailQuery.error)} />
          <Button type="button" tone="secondary" onClick={handleRetry}>
            다시 불러오기
          </Button>
        </div>
      ) : null}
    </Modal>
  );
};

export type { TaskUpdateEditorProps };
export { TaskUpdateEditor };
