/**
 * 파일명: src/features/tasks/taskStatusList.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태 코드의 유일한 정의
 */

/** 업무 상태 코드 */
type TaskStatus = 'ready' | 'pending' | 'running' | 'done' | 'failed';

const taskStatusList: readonly TaskStatus[] = ['ready', 'pending', 'running', 'done', 'failed'];

export type { TaskStatus };
export { taskStatusList };
