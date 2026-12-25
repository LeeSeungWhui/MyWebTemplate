/**
 * 파일명: src/features/auth/authOperations.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 세션과 계정 작업의 고정 메서드·경로·BFF 공개 범위
 */

const GET_SESSION = Object.freeze({ method: 'GET', path: '/auth/session', access: 'session' });
const LOGIN = Object.freeze({ method: 'POST', path: '/auth/login', access: 'session' });
const LOGOUT = Object.freeze({ method: 'POST', path: '/auth/logout', access: 'session' });
const REVOKE_ALL = Object.freeze({ method: 'POST', path: '/auth/revoke-all', access: 'session' });
const SIGNUP = Object.freeze({ method: 'POST', path: '/api/v1/auth/signup', access: 'public', idempotent: true });
const REQUEST_RESET = Object.freeze({
  method: 'POST',
  path: '/api/v1/auth/password-reset/request',
  access: 'public',
});
const COMPLETE_RESET = Object.freeze({
  method: 'POST',
  path: '/api/v1/auth/password-reset/complete',
  access: 'public',
});
const CHANGE_PASSWORD = Object.freeze({ method: 'POST', path: '/api/v1/auth/password-change', access: 'user' });

export { CHANGE_PASSWORD, COMPLETE_RESET, GET_SESSION, LOGIN, LOGOUT, REQUEST_RESET, REVOKE_ALL, SIGNUP };
