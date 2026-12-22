/**
 * 파일명: eslint.config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Showcase의 TS 6 타입 인식 ESLint와 TS 7 앱 타입검사 분리
 */

import { typedRules } from '@myweb/eslint-runner';

const restrictedZod = {
  group: ['zod', 'zod/**'],
  message: 'Import zod from src/lib/schema.ts in input modules only (strict CSP).',
};

export default [
  { ignores: ['src/routeTree.gen.ts', 'src/router.d.ts'] },
  typedRules(import.meta.dirname),
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx,mjs}'],
    ignores: ['src/lib/schema.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [restrictedZod],
        },
      ],
    },
  },
  {
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            restrictedZod,
            {
              regex: '(?:^|/)lib/schema(?:\\.[jt]s)?$',
              message: 'Import a named input validator from a non-TSX input module, not the Zod entrypoint.',
            },
          ],
        },
      ],
    },
  },
];
