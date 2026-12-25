/**
 * 파일명: src/features/tasks/acceptCreated.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 등록 응답에서 신규 업무 번호 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';
import { readTask } from './readTask.ts';

/**
 * @description 신규 업무와 서버가 부여한 번호 확인
 * @param reply - 등록 응답
 * @returns 신규 업무 번호
 * @throws 올바르지 않은 등록 결과 거절
 */
const acceptCreated = (reply: HttpReply): number => readTask(readSuccess(reply, 201).result).taskId;

export { acceptCreated };
