/**
 * 파일명: src/features/tasks/TaskDialogs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 등록·수정·삭제 대화상자 하나만 표시
 */

import { Confirm } from '@myweb/ui/Confirm';
import type { JSX } from 'react';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { TaskEditor } from './TaskEditor.tsx';
import { TaskUpdateEditor } from './TaskUpdateEditor.tsx';
import type { TaskDialogState } from './useRemovedTaskFocus.ts';

/** 업무 대화상자 계약 */
interface TaskDialogsProps {
  /** 저장값을 상세 캐시에 반영할 요청 문맥 */
  context: ApiRouteContext;
  /** 열린 대화상자 */
  dialogState: TaskDialogState;
  /** 닫기 요청 */
  onClose: () => void;
  /** 저장 성공 */
  onSaved: (taskId: number, isNew: boolean) => void;
  /** 수정 중 이미 삭제된 업무로 확인된 경우 */
  onMissing: (taskId: number, message: string) => void;
  /** 삭제 확정 */
  onDelete: (taskId: number) => void;
}

/**
 * @description 열린 종류에 맞는 대화상자 하나와 닫힐 때 초점을 돌려주는 삭제 확인창
 * @param props - 대화상자 상태와 저장·삭제 결과 처리
 * @returns 업무 대화상자
 * @throws 없음
 */
const TaskDialogs = ({
  context,
  dialogState,
  onClose,
  onSaved,
  onMissing,
  onDelete,
}: TaskDialogsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const { kind, taskId } = dialogState;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <>
      {kind === 'create' ? <TaskEditor context={context} onClose={onClose} onSaved={onSaved} /> : null}
      {kind === 'update' && taskId !== undefined ? (
        <TaskUpdateEditor context={context} taskId={taskId} onClose={onClose} onMissing={onMissing} onSaved={onSaved} />
      ) : null}
      <Confirm
        open={kind === 'delete'}
        title="업무 삭제"
        message="이 업무를 삭제하면 되돌릴 수 없습니다."
        tone="danger"
        confirmLabel="업무 삭제 확인"
        onClose={onClose}
        onConfirm={() => {
          if (kind === 'delete' && taskId !== undefined) onDelete(taskId);
        }}
      />
    </>
  );
};

export type { TaskDialogsProps };
export { TaskDialogs };
