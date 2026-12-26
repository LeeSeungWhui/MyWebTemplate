/**
 * 파일명: src/features/workspace/destination.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 작업 공간의 탭과 로그인 뒤 목적지
 */

type Destination = 'dashboard' | 'tasks' | 'settings';

/**
 * @description 로그인 직후 열 탭
 * @param target - 로그인 전에 고른 목적지
 * @returns 아는 탭이면 그대로, 아니면 요약
 * @throws 없음
 */
const afterLogin = (target: unknown): Destination =>
  target === 'tasks' || target === 'settings' ? target : 'dashboard';

export type { Destination };
export { afterLogin };
