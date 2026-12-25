/**
 * 파일명: src/lib/api/queryKey.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 조회·복원·무효화가 공유하는 순수 조회 키
 */

/** 구조로 직렬화할 조회 작업 */
interface ReadOperation {
  /** 조회 방식 */
  readonly method: 'GET';
  /** 조회 경로 */
  readonly path: string;
}

/** 조회 키의 선택 인자. 업무별 이름과 값은 등록한 입력 선택이 정함 */
interface QueryArguments {
  /** 목록 조건 */
  query?: object;
  /** 상세 경로 */
  path?: object;
}

/**
 * @description 조회 작업과 이미 정리한 검색 조건 또는 경로만 포함한 독립 캐시 키 구성
 * @param operation - 조회 작업
 * @param request - 정리한 조회 조건 또는 경로
 * @returns 전체 작업 접두 또는 개별 조회 키
 * @throws 없음
 */
const queryKey = (operation: ReadOperation, request?: QueryArguments): readonly [ReadOperation, QueryArguments?] => {
  if (request?.query !== undefined) return [operation, { query: request.query }];
  if (request?.path !== undefined) return [operation, { path: request.path }];
  return [operation];
};

export { queryKey };
