/**
 * 파일명: src/features/tasks/taskStatus.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태와 화면 이름
 */

const statuses = {
  ready: '준비',
  pending: '대기',
  running: '진행 중',
  done: '완료',
  failed: '실패',
};

type TaskStatus = keyof typeof statuses;

export type { TaskStatus };
export { statuses };
