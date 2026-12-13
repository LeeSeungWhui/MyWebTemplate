/**
 * 파일명: src/features/tasks/TaskUpdateEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 수정 대상 업무의 재조회와 편집 대화상자 연결
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Modal } from '@myweb/ui/Modal';
import { Skeleton } from '@myweb/ui/Skeleton';
import type { JSX } from 'react';
import * as Api from '../../lib/api';
import { getDataTemplateDetailApiV1DashboardDataIdGetOptions } from '../../lib/api/generated/@tanstack/react-query.gen';
import { TaskEditor } from './TaskEditor';

/** 업무 수정 대화상자 계약 */
interface TaskUpdateEditorProps {
  /** 수정할 업무 식별자 */
  dataId: number;
  /** 대화상자 닫기 요청 */
  onClose: () => void;
  /** 저장 성공 뒤 상위 목록 동기화 */
  onSaved: (dataId: number, isNew: boolean) => void;
}

/**
 * @description 편집 대상 재조회 후 초기화하거나 로딩·실패 복구 모달 제공
 * @param props - 수정 대상, 닫기 요청, 저장 완료 통지
 * @returns 대상 업무 편집 또는 복구 대화상자
 * @throws 없음
 */
const TaskUpdateEditor = ({ dataId, onClose, onSaved }: TaskUpdateEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const detailQuery = Api.useGet(getDataTemplateDetailApiV1DashboardDataIdGetOptions, { path: { dataId } });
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

  /* 7. 렌더링 ===================================================================================================================== */
  if (detailItem) return <TaskEditor initial={detailItem} onClose={onClose} onSaved={onSaved} />;
  return (
    <Modal open title="업무 수정" closeOnBackdrop={false} onClose={onClose}>
      {detailQuery.isPending ? <Skeleton /> : null}
      {detailQuery.isError ? (
        <div className="space-y-3">
          <Alert tone="error">편집할 업무를 불러오지 못했습니다.</Alert>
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
