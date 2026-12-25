/**
 * 파일명: src/features/tasks/taskOperations.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 작업의 고정 메서드·경로·BFF 공개 범위
 */

const LIST_TASKS = Object.freeze({
  method: 'GET',
  path: '/api/v1/task',
  access: 'user',
  query: Object.freeze(['page', 'size', 'q', 'taskSt', 'sort']),
});
const GET_STATS = Object.freeze({ method: 'GET', path: '/api/v1/task/stats', access: 'user' });
const GET_TASK = Object.freeze({ method: 'GET', path: '/api/v1/task/{taskId}', access: 'user' });
const CREATE_TASK = Object.freeze({ method: 'POST', path: '/api/v1/task', access: 'user', idempotent: true });
const UPDATE_TASK = Object.freeze({ method: 'POST', path: '/api/v1/task/{taskId}/update', access: 'user' });
const DELETE_TASK = Object.freeze({
  method: 'POST',
  path: '/api/v1/task/{taskId}/delete',
  access: 'user',
  bodyless: true,
});

export { CREATE_TASK, DELETE_TASK, GET_STATS, GET_TASK, LIST_TASKS, UPDATE_TASK };
