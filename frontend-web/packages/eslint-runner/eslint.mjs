#!/usr/bin/env node
/**
 * 파일명: packages/eslint-runner/eslint.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 앱의 기존 eslint 명령을 격리 패키지의 CLI로 전달
 */

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
require(join(dirname(require.resolve('eslint/package.json')), 'bin/eslint.js'));
