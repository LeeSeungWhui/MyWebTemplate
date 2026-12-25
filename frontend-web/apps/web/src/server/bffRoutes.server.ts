/**
 * 파일명: src/server/bffRoutes.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 작업 상수에서 도출한 BFF 허용 경로와 세션 동작
 */

import '@tanstack/react-start/server-only';

import * as authOperations from '../features/auth/authOperations.ts';
import * as profileOperations from '../features/settings/profileOperations.ts';
import * as taskOperations from '../features/tasks/taskOperations.ts';
import type { ApiOperation } from '../lib/api/client.ts';

/** 세션 동작 값 */
interface SessionActionValue {
  /** 승인된 세션 동작 */
  action: 'login' | 'session' | 'logout' | 'revoke-all';
}

const OPERATION_LIST: readonly ApiOperation[] = [
  ...Object.values(authOperations),
  ...Object.values(profileOperations),
  ...Object.values(taskOperations),
];

const sessionActionMap = new Map<ApiOperation, SessionActionValue['action']>([
  [authOperations.GET_SESSION, 'session'],
  [authOperations.LOGIN, 'login'],
  [authOperations.LOGOUT, 'logout'],
  [authOperations.REVOKE_ALL, 'revoke-all'],
]);

/**
 * @description 경로 변수에 허용한 양의 안전한 정수 판정
 * @param segment - 디코딩하지 않은 경로 구간
 * @returns 업무 번호로 전달할 수 있는지 여부
 * @throws 없음
 */
const isTargetNumber = (segment: string): boolean =>
  /^[1-9]\d*$/.test(segment) && Number.isSafeInteger(Number(segment));

/**
 * @description 원본 경로와 구간별로 일치하는 작업 선택. 같은 경로의 조회와 등록은 함께 반환
 * @param path - BFF 접두를 뺀 원본 경로
 * @returns 허용한 작업 목록
 * @throws 없음
 */
const findOperations = (path: string): ApiOperation[] => {
  const segmentList = path.split('/');
  return OPERATION_LIST.filter((operation) => {
    const expectedList = operation.path.split('/');
    return (
      expectedList.length === segmentList.length &&
      expectedList.every((expected, index) =>
        expected.startsWith('{') ? isTargetNumber(segmentList[index]) : expected === segmentList[index],
      )
    );
  });
};

export type { SessionActionValue };
export { findOperations, sessionActionMap };
