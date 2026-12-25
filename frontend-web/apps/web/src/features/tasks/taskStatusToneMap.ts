/**
 * 파일명: src/features/tasks/taskStatusToneMap.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태별 공용 배지 톤
 */

import type { BadgeProps } from '@myweb/ui/Badge';
import type { TaskStatus } from './taskStatusList.ts';

const taskStatusToneMap: { readonly [Status in TaskStatus]: BadgeProps['tone'] } = {
  ready: 'neutral',
  pending: 'warning',
  running: 'info',
  done: 'success',
  failed: 'error',
};

export { taskStatusToneMap };
