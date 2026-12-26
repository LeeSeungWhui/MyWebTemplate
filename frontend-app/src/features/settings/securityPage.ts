/**
 * 파일명: src/features/settings/securityPage.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Core 웹 보안 설정의 주소
 */

/**
 * @description 비밀번호 변경과 모든 기기 로그아웃을 하는 Core 화면 주소
 * @param core - Core 주소
 * @returns 보안 탭을 여는 전체 주소
 * @throws 없음
 */
const securityPage = (core: string) => `${core}/dashboard/settings?tab=security`;

export { securityPage };
