/**
 * 파일명: src/features/tasks/acceptDeleted.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 삭제 응답과 요청한 업무 번호 대조
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';
import type { TaskPath } from './readTaskPath.ts';

/**
 * @description 삭제 대상과 완료된 업무 번호 대조
 * @param reply - 삭제 응답
 * @param request - 대상 업무 요청
 * @returns 없음
 * @throws 삭제 대상 불일치 거절
 */
const acceptDeleted = (reply: HttpReply, request: { path?: TaskPath }): void => {
  if (readSuccess(reply).result.taskId !== request.path?.taskId) throw new Error('Unexpected deleted task ID');
};

export { acceptDeleted };
