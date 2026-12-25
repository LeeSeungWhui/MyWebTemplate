/**
 * 파일명: src/features/tasks/parseTaskList.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 조회 키와 전송이 함께 쓰는 업무 검색 조건 정리
 */

import type { RequestParts } from '../../lib/api/client.ts';
import { readTaskQuery, type TaskQuery } from './readTaskQuery.ts';

/**
 * @description 미지정 값을 빼고 정렬 표기를 맞춘 업무 검색 조건 선택
 * @param request - 목록 검색 조건
 * @returns 정리한 검색 조건
 * @throws 유효하지 않은 검색 조건 거절
 */
const parseTaskList = (request: { query?: TaskQuery } = {}): RequestParts => ({
  query: request.query === undefined ? request.query : readTaskQuery(request.query),
});

export { parseTaskList };
