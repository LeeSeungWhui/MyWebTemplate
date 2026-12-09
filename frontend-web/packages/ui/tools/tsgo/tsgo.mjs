#!/usr/bin/env node
/**
 * 파일명: tools/tsgo/tsgo.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공식 TypeScript 7의 tsc 바이너리에 대한 워크스페이스 로컬 tsgo 진입점
 */

// TypeScript 7 ships its native Go compiler under the tsc bin name.
await import(new URL('./bin/tsc', import.meta.resolve('typescript/package.json')).href);
