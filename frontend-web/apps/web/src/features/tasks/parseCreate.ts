/**
 * 파일명: src/features/tasks/parseCreate.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 제목과 진행 상태가 필수인 업무 등록 요청
 */

import type * as Api from '../../lib/api';
import type { RequestParts } from '../../lib/api/client';
import { parseTaskBody, type TaskEdit } from './parseTaskBody';

/**
 * @description 신규 업무 본문과 재시도 키 선택
 * @param request - 신규 업무 입력
 * @returns 업무 등록 요청
 * @throws 폐기된 업무 키가 섞인 요청 거절
 */
const parseCreate = (request: {
  body: TaskEdit & { dataNm: string; statCd: string };
  headers?: Api.RetryKey;
}): RequestParts => ({
  body: parseTaskBody(request.body),
  idempotencyKey: request.headers?.['Idempotency-Key'],
});

export { parseCreate };
