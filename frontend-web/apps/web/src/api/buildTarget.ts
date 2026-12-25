/**
 * 파일명: src/api/buildTarget.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 등록한 작업의 경로 변수 치환
 */

import type { TaskPath } from '../features/tasks/readTaskPath.ts';

/**
 * @description 업무 번호를 넣은 전송 경로 확정
 * @param operation - 등록한 작업
 * @param request - 입력 선택을 통과한 요청 값
 * @returns 변수 구간이 남지 않은 경로
 * @throws 변수가 남거나 경로에 없는 변수를 받은 경우 거절
 */
const buildTarget = (operation: { path: string }, request: { path?: TaskPath }): string => {
  const path = request.path ? operation.path.replace('{taskId}', String(request.path.taskId)) : operation.path;
  if (/[{}]/.test(path) || (request.path && path === operation.path)) throw new Error('Unresolved API path');
  return path;
};

export { buildTarget };
