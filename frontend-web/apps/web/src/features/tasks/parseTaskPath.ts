/**
 * 파일명: src/features/tasks/parseTaskPath.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 상세 조회와 삭제의 대상 업무 선택
 */

import { readTaskPath, type TaskPath, type TaskRequest } from './readTaskPath.ts';

/**
 * @description 상세 조회·삭제의 경로 변수 선택
 * @param request - 대상 업무
 * @returns 검증된 경로 변수
 * @throws 잘못된 업무 번호 거절
 */
const parseTaskPath = (request: { path: TaskPath }): TaskRequest => ({ path: readTaskPath(request.path) });

export { parseTaskPath };
