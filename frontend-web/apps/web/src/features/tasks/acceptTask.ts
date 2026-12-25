/**
 * 파일명: src/features/tasks/acceptTask.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 상세·수정 응답과 요청한 업무 번호 대조
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess, type Success } from '../../lib/api/readSuccess.ts';
import { readTask, type Task } from './readTask.ts';
import type { TaskPath } from './readTaskPath.ts';

/**
 * @description 조회·수정 대상과 응답 업무 번호 대조
 * @param reply - 업무 응답
 * @param request - 대상 업무 요청
 * @returns 검증된 업무
 * @throws 잘못된 항목 또는 대상 불일치 거절
 */
const acceptTask = (reply: HttpReply, request: { path?: TaskPath }): Success<Task> => {
  const envelope = readSuccess(reply);
  const task = readTask(envelope.result);
  if (task.taskId !== request.path?.taskId) throw new Error('Unexpected task ID');
  return { ...envelope, result: task };
};

export { acceptTask };
