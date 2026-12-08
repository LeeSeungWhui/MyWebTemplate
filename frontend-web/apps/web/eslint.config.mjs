/**
 * 파일명: eslint.config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core의 TS 6 타입 인식 ESLint와 TS 7 앱 타입검사 분리
 */

import { typedRules } from '@myweb/eslint-runner';

export default [
  { ignores: ['src/routeTree.gen.ts', 'src/lib/api/generated/**'] },
  typedRules(import.meta.dirname),
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx,mjs}'],
    ignores: ['src/lib/schema.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['zod', 'zod/**'], message: 'Import z from src/lib/schema.ts (strict CSP).' },
          ],
        },
      ],
    },
  },
];
