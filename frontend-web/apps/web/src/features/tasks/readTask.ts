/**
 * 파일명: src/features/tasks/readTask.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 화면에서 사용하는 업무 값 판정과 허용 속성 투영
 */

import { readObject } from '../../lib/api/readObject';
import type { TaskStatusLabelMap } from './taskStatusLabelMap';

/** 화면과 편집기가 공유하는 업무 한 건 */
interface Task {
  /** 업무 번호 */
  dataNo: number;
  /** 제목 */
  dataNm: string;
  /** 설명 */
  dataDesc: string;
  /** 진행 상태 */
  statCd: keyof TaskStatusLabelMap;
  /** 금액 */
  amt: number;
  /** 태그 문자열 또는 목록 */
  tagJson: string | string[];
  /** 등록 일시 */
  regDt: string | null;
}

/**
 * @description 업무 응답의 필수 속성과 상태 확인
 * @param value - 검증 전 항목
 * @returns 허용 속성만 포함한 업무
 * @throws 유효하지 않은 업무 거절
 */
const readTask = (value: unknown): Task => {
  const row = readObject(value);
  if (
    'id' in row ||
    'title' in row ||
    'description' in row ||
    'status' in row ||
    'amount' in row ||
    'tags' in row ||
    'createdAt' in row
  )
    throw new Error('Invalid task fields');
  const { dataNo, dataNm, dataDesc, statCd, amt, tagJson, regDt } = row;
  if (
    typeof dataNo !== 'number' ||
    !Number.isSafeInteger(dataNo) ||
    dataNo <= 0 ||
    typeof dataNm !== 'string' ||
    typeof dataDesc !== 'string'
  )
    throw new Error('Invalid task');
  if (statCd !== 'ready' && statCd !== 'pending' && statCd !== 'running' && statCd !== 'done' && statCd !== 'failed')
    throw new Error('Invalid task status');
  if (typeof amt !== 'number' || !Number.isFinite(amt)) throw new Error('Invalid amount');
  if (typeof tagJson !== 'string' && !(Array.isArray(tagJson) && tagJson.every((tag) => typeof tag === 'string')))
    throw new Error('Invalid tags');
  if (regDt !== null && typeof regDt !== 'string') throw new Error('Invalid date');
  return { dataNo, dataNm, dataDesc, statCd, amt, tagJson, regDt };
};

export type { Task };
export { readTask };
