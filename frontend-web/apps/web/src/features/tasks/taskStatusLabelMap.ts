/**
 * 파일명: src/features/tasks/taskStatusLabelMap.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 상태별 사용자 표시 문구
 */

/** 업무 상태 문구 표 */
interface TaskStatusLabelMap {
  /** 준비 상태 문구 */
  ready: string;
  /** 대기 상태 문구 */
  pending: string;
  /** 진행 중 상태 문구 */
  running: string;
  /** 완료 상태 문구 */
  done: string;
  /** 실패 상태 문구 */
  failed: string;
}

const taskStatusLabelMap: TaskStatusLabelMap = {
  ready: '준비',
  pending: '대기',
  running: '진행 중',
  done: '완료',
  failed: '실패',
};

export type { TaskStatusLabelMap };
export { taskStatusLabelMap };
