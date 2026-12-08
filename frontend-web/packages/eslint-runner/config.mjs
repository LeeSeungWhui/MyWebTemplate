/**
 * 파일명: packages/eslint-runner/config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: TS 6 환경의 React·TanStack 타입 인식 ESLint 정책
 */

import query from '@tanstack/eslint-plugin-query';
import router from '@tanstack/eslint-plugin-router';
import parser from '@typescript-eslint/parser';
import hooks from 'eslint-plugin-react-hooks';

/** @description 호출 앱의 tsconfig로 검사하는 React 및 TanStack 규칙 전체 구성 */
function typedRules(tsconfigRootDir) {
  return {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    languageOptions: {
      parser,
      parserOptions: { projectService: true, tsconfigRootDir },
    },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    plugins: {
      'react-hooks': hooks,
      '@tanstack/query': query,
      '@tanstack/router': router,
    },
    rules: {
      ...hooks.configs.recommended.rules,
      ...query.configs.recommended.rules,
      ...router.configs.recommended.rules,
    },
  };
}

export { typedRules };
