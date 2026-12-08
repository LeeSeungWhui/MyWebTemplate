/**
 * 파일명: src/features/tasks/taskStatus.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 업무 상태의 생성 SDK 계약과 공통 표시 라벨
 */

import { z } from '../../lib/schema';

const taskStatusSchema = z.enum(['ready', 'pending', 'running', 'done', 'failed']);
const taskStatusLabels = {
  ready: '준비',
  pending: '대기',
  running: '진행 중',
  done: '완료',
  failed: '실패',
};
const taskStatusOptions = taskStatusSchema.options.map((value) => ({
  value,
  label: taskStatusLabels[value],
}));

export { taskStatusLabels, taskStatusOptions, taskStatusSchema };
