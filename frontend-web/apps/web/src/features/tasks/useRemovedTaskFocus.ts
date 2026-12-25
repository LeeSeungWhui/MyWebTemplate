/**
 * 파일명: src/features/tasks/useRemovedTaskFocus.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 삭제된 행과 함께 사라진 초점 복구
 */

import { type RefObject, useEffect, useRef } from 'react';
import type { Task } from './readTask.ts';

/** 업무 대화상자 상태 */
interface TaskDialogState {
  /** 열린 대화상자 종류 */
  kind?: 'create' | 'update' | 'delete';
  /** 수정·삭제 대상 업무 식별자 */
  taskId?: number;
}

/**
 * @description 삭제된 행과 그 대화상자가 모두 사라진 뒤 초점이 유실된 경우에만 지정한 버튼으로 이동
 * @param taskList - 화면에 표시 중인 업무
 * @param dialogState - 열린 대화상자
 * @param returnFocusRef - 초점을 받을 버튼
 * @returns 제거할 업무를 알리는 함수
 * @throws 없음
 */
const useRemovedTaskFocus = (
  taskList: Task[] | undefined,
  dialogState: TaskDialogState,
  returnFocusRef: RefObject<HTMLButtonElement | null>,
): ((taskId: number) => void) => {
  const removedTaskIdRef = useRef<number | undefined>(undefined);

  /** @description 브라우저가 문서로 옮긴 초점을 화면의 버튼과 맞춤 */
  useEffect(() => {
    const taskId = removedTaskIdRef.current;
    if (taskId === undefined || dialogState.taskId === taskId) return;
    if (taskList?.some((task) => task.taskId === taskId)) return;
    removedTaskIdRef.current = undefined;
    if (dialogState.kind) return;
    const focused = document.activeElement;
    if (focused === document.body || focused?.closest('dialog:not([open])')) returnFocusRef.current?.focus();
  }, [dialogState, returnFocusRef, taskList]);

  return (taskId) => {
    removedTaskIdRef.current = taskId;
  };
};

export type { TaskDialogState };
export { useRemovedTaskFocus };
