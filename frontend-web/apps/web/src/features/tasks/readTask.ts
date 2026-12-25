/**
 * 파일명: src/features/tasks/readTask.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 화면에서 사용하는 업무 값 판정과 허용 속성 투영
 */

import { readObject } from '../../lib/api/readObject.ts';
import { isDecimal } from '../../lib/isDecimal.ts';
import type { TaskStatusLabelMap } from './taskStatusLabelMap.ts';

/** 화면과 편집기가 공유하는 업무 한 건 */
interface Task {
  /** 업무 번호 */
  taskId: number;
  /** 제목 */
  taskNm: string;
  /** 설명 */
  taskDesc: string;
  /** 진행 상태 */
  taskSt: keyof TaskStatusLabelMap;
  /** 자릿수 제한이 없는 10진수 문자열 금액 */
  taskAmt: string;
  /** 태그 목록 */
  tagJson: string[];
  /** 시간대를 포함한 등록 일시 */
  insertDt: string;
  /** 시간대를 포함한 마지막 수정 일시 */
  updateDt: string;
}

/**
 * @description 업무 응답의 필수 속성과 상태 확인
 * @param value - 검증 전 항목
 * @returns 허용 속성만 포함한 업무
 * @throws 유효하지 않은 업무 거절
 */
const readTask = (value: unknown): Task => {
  const { taskId, taskNm, taskDesc, taskSt, taskAmt, tagJson, insertDt, updateDt } = readObject(value);
  if (
    typeof taskId !== 'number' ||
    !Number.isSafeInteger(taskId) ||
    taskId <= 0 ||
    typeof taskNm !== 'string' ||
    typeof taskDesc !== 'string'
  )
    throw new Error('Invalid task');
  if (taskSt !== 'ready' && taskSt !== 'pending' && taskSt !== 'running' && taskSt !== 'done' && taskSt !== 'failed')
    throw new Error('Invalid task status');
  if (!isDecimal(taskAmt)) throw new Error('Invalid amount');
  if (!Array.isArray(tagJson) || !tagJson.every((tag) => typeof tag === 'string')) throw new Error('Invalid tags');
  if (typeof insertDt !== 'string' || typeof updateDt !== 'string') throw new Error('Invalid date');
  return { taskId, taskNm, taskDesc, taskSt, taskAmt, tagJson, insertDt, updateDt };
};

export type { Task };
export { readTask };
