/**
 * 파일명: src/features/auth/authOperations.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 세션과 계정 작업의 고정 메서드·경로
 */

const GET_SESSION = Object.freeze({ method: 'GET', path: '/auth/session' });
const LOGIN = Object.freeze({ method: 'POST', path: '/auth/login' });
const LOGOUT = Object.freeze({ method: 'POST', path: '/auth/logout' });
const REVOKE_ALL = Object.freeze({ method: 'POST', path: '/auth/revoke-all' });
const SIGNUP = Object.freeze({ method: 'POST', path: '/api/v1/auth/signup' });
const REQUEST_RESET = Object.freeze({ method: 'POST', path: '/api/v1/auth/password-reset/request' });
const COMPLETE_RESET = Object.freeze({ method: 'POST', path: '/api/v1/auth/password-reset/complete' });
const CHANGE_PASSWORD = Object.freeze({ method: 'POST', path: '/api/v1/auth/password-change' });

export { CHANGE_PASSWORD, COMPLETE_RESET, GET_SESSION, LOGIN, LOGOUT, REQUEST_RESET, REVOKE_ALL, SIGNUP };
