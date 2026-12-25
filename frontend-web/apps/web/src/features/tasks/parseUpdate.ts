/**
 * 파일명: src/features/tasks/parseUpdate.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 번호와 변경한 항목만 사용하는 부분 수정 요청
 */

import type { RequestParts } from '../../lib/api/client.ts';
import { parseTaskBody, type TaskEdit } from './parseTaskBody.ts';
import { readTaskPath, type TaskPath } from './readTaskPath.ts';

/**
 * @description 수정 대상과 변경 항목 선택
 * @param request - 업무 수정 입력
 * @returns 업무 수정 요청
 * @throws 잘못된 업무 번호 또는 폐기된 업무 키 거절
 */
const parseUpdate = (request: { path: TaskPath; body: TaskEdit }): RequestParts => ({
  path: readTaskPath(request.path),
  body: parseTaskBody(request.body),
});

export { parseUpdate };
