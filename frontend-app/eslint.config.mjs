/**
 * 파일명: eslint.config.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: React 훅 규칙과 lib → features/*.ts → api → features/*.tsx → App 단방향 import 경계
 */

import parser from '@typescript-eslint/parser';
import hooks from 'eslint-plugin-react-hooks';

const app = {
  regex: '(?:^|/)App(?:\\.tsx)?$',
  message: 'Only the entry point imports App.',
};

/** @description 한 층이 가져올 수 없는 경로를 막는 설정. 타입만 가져오는 import와 re-export도 막는다. */
const layer = (files, ...patterns) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [app, ...patterns] }] },
});

export default [
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    plugins: { 'react-hooks': hooks },
    rules: hooks.configs.recommended.rules,
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: [
            'ImportExpression',
            'TSImportType',
            'TSImportEqualsDeclaration',
            'CallExpression[callee.name="require"]',
          ].join(', '),
          message: 'Use static imports so the layer rules see every dependency.',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/App.tsx', 'src/{lib,api}/**', 'src/features/**'],
    rules: {
      'no-restricted-syntax': ['error', { selector: 'Program', message: 'Put the file in lib, features or api.' }],
    },
  },
  layer(['src/lib/**/*.{ts,tsx}'], {
    regex: '(?:^|/)(?:api|features)(?:/|$)',
    message: 'lib imports only lib.',
  }),
  layer(['src/features/**/*.ts'], {
    regex: '(?:^|/)api(?:/|$)|^\\.(?!.*(?:/lib/.+|\\.ts)$)',
    message: 'A feature .ts module imports only lib and other feature .ts modules.',
  }),
  layer(['src/api/**/*.{ts,tsx}'], {
    regex: '(?:^|/)features/(?!.*\\.ts$)',
    message: 'api imports only lib, feature .ts modules and api.',
  }),
  layer(['src/features/**/*.tsx']),
];
