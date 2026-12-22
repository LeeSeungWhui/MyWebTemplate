/**
 * 파일명: src/features/tasks/parseTaskBody.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 등록과 수정이 공유하는 업무 편집 항목과 전송 본문 선택
 * 등록(parseCreate)은 제목·상태가 필수이고 재시도 키를 받는다. 수정(parseUpdate)은 업무 번호와 변경 항목만 받는다.
 */

import type { Task } from './readTask';

/** 업무 편집에서 입력 가능한 값 */
interface TaskEdit {
  /** 제목 */
  dataNm?: string | null;
  /** 설명 */
  dataDesc?: string | null;
  /** 진행 상태 */
  statCd?: string | null;
  /** 금액 */
  amt?: number | null;
  /** 태그 */
  tagJson?: Task['tagJson'] | null;
}

/**
 * @description 업무 편집 가능 필드만 선택
 * @param body - 편집한 항목
 * @returns 업무 저장 값
 * @throws 폐기된 업무 키가 섞인 요청 거절
 */
const parseTaskBody = (body: TaskEdit): TaskEdit => {
  if ('title' in body || 'description' in body || 'status' in body || 'amount' in body || 'tags' in body)
    throw new Error('Invalid task fields');
  const { dataNm, dataDesc, statCd, amt, tagJson } = body;
  return { dataNm, dataDesc, statCd, amt, tagJson };
};

export type { TaskEdit };
export { parseTaskBody };
