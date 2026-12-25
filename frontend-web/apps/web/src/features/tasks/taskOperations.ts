/**
 * 파일명: src/features/tasks/taskOperations.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 작업의 고정 메서드·경로
 */

const LIST_TASKS = Object.freeze({ method: 'GET', path: '/api/v1/task' });
const GET_STATS = Object.freeze({ method: 'GET', path: '/api/v1/task/stats' });
const GET_TASK = Object.freeze({ method: 'GET', path: '/api/v1/task/{taskId}' });
const CREATE_TASK = Object.freeze({ method: 'POST', path: '/api/v1/task' });
const UPDATE_TASK = Object.freeze({ method: 'POST', path: '/api/v1/task/{taskId}/update' });
const DELETE_TASK = Object.freeze({ method: 'POST', path: '/api/v1/task/{taskId}/delete' });

export { CREATE_TASK, DELETE_TASK, GET_STATS, GET_TASK, LIST_TASKS, UPDATE_TASK };
