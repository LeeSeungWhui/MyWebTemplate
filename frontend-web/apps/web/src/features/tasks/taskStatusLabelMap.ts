/**
 * 파일명: src/features/tasks/taskStatusLabelMap.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태별 사용자 표시 문구
 */

import type { TaskStatus } from './taskStatusList.ts';

const taskStatusLabelMap: { readonly [Status in TaskStatus]: string } = {
  ready: '준비',
  pending: '대기',
  running: '진행 중',
  done: '완료',
  failed: '실패',
};

export { taskStatusLabelMap };
