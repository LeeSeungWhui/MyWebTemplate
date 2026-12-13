/**
 * 파일명: eslint.config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 앱에 의존하지 않는 공통 UI의 정적 import 경계
 */

import { typedRules } from '@myweb/eslint-runner';

const staticImportOnly = [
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
];

export default [
  typedRules(import.meta.dirname),
  {
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!(?:react|(\\./[A-Za-z][\\w.-]*))$)',
              caseSensitive: true,
              message: 'Import only React or a sibling component or helper in the same directory.',
            },
          ],
        },
      ],
      'no-restricted-syntax': staticImportOnly,
    },
  },
  {
    files: ['src/form/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!(?:react|@tanstack/react-form|(\\.\\./components/[A-Za-z][\\w.-]*)|(\\./[A-Za-z][\\w.-]*))$)',
              caseSensitive: true,
              message: 'Import only React, TanStack Form, shared controls or a local form helper.',
            },
          ],
        },
      ],
      'no-restricted-syntax': staticImportOnly,
    },
  },
];
