export const authTitles = {
  login: '로그인',
  signup: '회원가입',
  forgot: '비밀번호 찾기',
  reset: '비밀번호 재설정',
};
export type AuthRoute = keyof typeof authTitles;
export const authRoutes: AuthRoute[] = ['login', 'signup', 'forgot', 'reset'];
