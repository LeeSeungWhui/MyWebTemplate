/**
 * 파일명: src/features/tasks/readTaskPath.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 상세·수정·삭제 작업의 대상 번호 확인
 */

import type { RequestParts } from '../../lib/api/client.ts';

/** 업무 경로 변수 */
interface TaskPath {
  /** 대상 업무 번호 */
  taskId: number;
}

/** 대상 업무를 고른 요청 값 */
interface TaskRequest extends RequestParts {
  /** 승인한 경로 변수 */
  path: TaskPath;
}

/**
 * @description 양의 안전한 정수로 된 업무 번호만 경로에 사용
 * @param path - 업무 경로 변수
 * @returns 승인한 경로 변수
 * @throws 잘못된 대상 번호 거절
 */
const readTaskPath = (path: TaskPath): TaskPath => {
  const { taskId } = path;
  if (!Number.isSafeInteger(taskId) || taskId <= 0) throw new Error('Invalid task ID');
  return { taskId };
};

export type { TaskPath, TaskRequest };
export { readTaskPath };
