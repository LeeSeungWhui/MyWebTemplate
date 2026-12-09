/**
 * 파일명: eslint.config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 앱에 의존하지 않는 공통 UI의 정적 import 경계
 */

import { typedRules } from '@myweb/eslint-runner';

export default [
  typedRules(import.meta.dirname),
  {
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!(?:react|\\./[A-Z][A-Za-z0-9]*(?:\\.tsx)?)$)',
              caseSensitive: true,
              message: 'Import only React or a component in the same directory.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: [
            'ImportExpression',
            'TSImportType',
            'TSImportEqualsDeclaration',
            'CallExpression[callee.name="require"]',
          ].join(', '),
          message: 'Use static imports for shared UI dependencies.',
        },
      ],
    },
  },
];
