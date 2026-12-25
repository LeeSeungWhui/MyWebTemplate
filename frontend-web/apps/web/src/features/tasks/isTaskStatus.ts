/**
 * 파일명: src/features/tasks/isTaskStatus.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 응답에 든 업무 상태 코드 판정
 */

import { type TaskStatus, taskStatusList } from './taskStatusList.ts';

/**
 * @description 응답 값이 업무 상태 코드인지 판정
 * @param value - 검증 전 값
 * @returns 업무 상태 여부
 * @throws 없음
 */
const isTaskStatus = (value: unknown): value is TaskStatus => taskStatusList.some((taskStatus) => taskStatus === value);

export { isTaskStatus };
