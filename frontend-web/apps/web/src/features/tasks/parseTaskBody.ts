/**
 * 파일명: src/features/tasks/parseTaskBody.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 등록과 수정이 공유하는 업무 편집 항목과 전송 본문 선택
 * 등록(parseCreate)은 제목·상태가 필수이고 재시도 키를 받는다. 수정(parseUpdate)은 업무 번호와 변경 항목만 받는다.
 */

import type { Task } from './readTask.ts';

/** 업무 편집에서 입력 가능한 값 */
interface TaskEdit {
  /** 제목 */
  taskNm?: string | null;
  /** 설명 */
  taskDesc?: string | null;
  /** 진행 상태 */
  taskSt?: string | null;
  /** 10진수 문자열 금액 */
  taskAmt?: string | null;
  /** 태그 */
  tagJson?: Task['tagJson'] | null;
}

/**
 * @description 업무 편집 가능 필드만 선택
 * @param body - 편집한 항목
 * @returns 업무 저장 값
 * @throws 없음
 */
const parseTaskBody = (body: TaskEdit): TaskEdit => {
  const { taskNm, taskDesc, taskSt, taskAmt, tagJson } = body;
  return { taskNm, taskDesc, taskSt, taskAmt, tagJson };
};

export type { TaskEdit };
export { parseTaskBody };
