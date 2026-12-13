/**
 * 파일명: src/features/tasks/taskStatusSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 상태의 생성 SDK 계약
 */

import { z } from '../../lib/schema';

const taskStatusSchema = z.enum(['ready', 'pending', 'running', 'done', 'failed']);

export { taskStatusSchema };
