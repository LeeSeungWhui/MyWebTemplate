/**
 * 파일명: src/features/auth/authRoutes.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 게스트 전용 인증 화면의 경로와 제목
 */

const authTitles = {
  login: '로그인',
  signup: '회원가입',
  forgot: '비밀번호 찾기',
  reset: '비밀번호 재설정',
};

type AuthRoute = keyof typeof authTitles;

const authRoutes: AuthRoute[] = ['login', 'signup', 'forgot', 'reset'];

export type { AuthRoute };
export { authRoutes, authTitles };
