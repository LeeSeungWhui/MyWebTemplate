/**
 * 파일명: src/features/tasks/taskStatusToneMap.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 상태별 공용 배지 톤
 */

/** 업무 상태 톤 표 */
interface TaskStatusToneMap {
  /** 준비 상태 톤 */
  ready: 'neutral';
  /** 대기 상태 톤 */
  pending: 'warning';
  /** 진행 중 상태 톤 */
  running: 'info';
  /** 완료 상태 톤 */
  done: 'success';
  /** 실패 상태 톤 */
  failed: 'error';
}

const taskStatusToneMap: TaskStatusToneMap = {
  ready: 'neutral',
  pending: 'warning',
  running: 'info',
  done: 'success',
  failed: 'error',
};

export type { TaskStatusToneMap };
export { taskStatusToneMap };
