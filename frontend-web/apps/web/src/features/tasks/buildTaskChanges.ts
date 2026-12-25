/**
 * 파일명: src/features/tasks/buildTaskChanges.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 수정에서 실제로 바뀐 항목만 고르는 판정
 */

import type { TaskEdit } from './parseTaskBody.ts';
import type { Task } from './readTask.ts';
import type { TaskInput } from './taskValidation.ts';

/** 사용자가 직접 고친 입력 */
interface EditedFields {
  /** 제목을 고쳤는지 여부 */
  taskNm: boolean;
  /** 설명을 고쳤는지 여부 */
  taskDesc: boolean;
  /** 진행 상태를 고쳤는지 여부 */
  taskSt: boolean;
  /** 금액을 고쳤는지 여부 */
  taskAmt: boolean;
}

/**
 * @description 사용자가 고쳤고 저장된 값과도 다른 항목만 남겨 다른 기기의 변경을 덮지 않게 함
 * @param saved - 편집을 시작할 때 저장되어 있던 업무
 * @param draft - 검증과 정리를 마친 입력
 * @param edited - 항목별 사용자 수정 여부
 * @param sent - 같은 편집에서 실패한 직전 저장의 본문. 서버에는 반영됐을 수 있어 되돌린 값도 보냄
 * @returns 바뀐 항목만 담은 전송 본문. 없으면 빈 객체
 * @throws 없음
 */
const buildTaskChanges = (saved: Task, draft: TaskInput, edited: EditedFields, sent: TaskEdit): TaskEdit => ({
  ...(edited.taskNm && ('taskNm' in sent || draft.taskNm !== saved.taskNm) ? { taskNm: draft.taskNm } : {}),
  ...(edited.taskDesc && ('taskDesc' in sent || draft.taskDesc !== saved.taskDesc) ? { taskDesc: draft.taskDesc } : {}),
  ...(edited.taskSt && ('taskSt' in sent || draft.taskSt !== saved.taskSt) ? { taskSt: draft.taskSt } : {}),
  ...(edited.taskAmt && ('taskAmt' in sent || draft.taskAmt !== saved.taskAmt) ? { taskAmt: draft.taskAmt } : {}),
});

export type { EditedFields };
export { buildTaskChanges };
