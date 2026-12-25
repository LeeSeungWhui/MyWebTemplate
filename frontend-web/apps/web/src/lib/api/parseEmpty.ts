/**
 * 파일명: src/lib/api/parseEmpty.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 입력이 없는 작업의 전송 값과 호출자에게 금지한 설정
 */

import type { RequestParts } from './client.ts';

/** 전송 설정과 쿼리 실행 권한은 파사드에서만 소유 */
interface ReservedOptions {
  /** 요청별 클라이언트 */
  client?: never;
  /** 요청 대상 */
  url?: never;
  /** 네트워크 전송 구현 */
  fetch?: never;
  /** 고정 BFF 주소 */
  baseUrl?: never;
  /** 고정 HTTP 방식 */
  method?: never;
  /** 고정 조회 함수 */
  queryFn?: never;
  /** 고정 캐시 키 */
  queryKey?: never;
}

/**
 * @description 입력을 받지 않는 작업에서 전송 제어와 본문 제외
 * @param _request - 사용하지 않는 빈 인자
 * @returns 빈 요청 값
 * @throws 없음
 */
const parseEmpty = (_request: ReservedOptions = {}): RequestParts => ({});

export type { ReservedOptions };
export { parseEmpty };
