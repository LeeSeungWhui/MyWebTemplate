/**
 * 파일명: src/features/settings/profileOperations.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 프로필과 알림 저장의 고정 메서드·경로
 */

const GET_PROFILE = Object.freeze({ method: 'GET', path: '/api/v1/profile/me' });
const UPDATE_PROFILE = Object.freeze({ method: 'POST', path: '/api/v1/profile/me/update' });

export { GET_PROFILE, UPDATE_PROFILE };
