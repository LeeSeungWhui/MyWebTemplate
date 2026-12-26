/**
 * 파일명: src/lib/themeMode.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 화면 모드의 종류와 저장값 해석
 */

/** 자동은 기기 설정을 따른다. */
type Mode = 'auto' | 'light' | 'dark';

/**
 * @description 저장된 값의 화면 모드 해석
 * @param value - 저장소에서 읽은 값
 * @returns 아는 값이면 그대로, 아니면 자동
 * @throws 없음
 */
const themeMode = (value: unknown): Mode => (value === 'dark' || value === 'light' ? value : 'auto');

export type { Mode };
export { themeMode };
