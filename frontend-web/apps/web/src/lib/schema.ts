/**
 * 파일명: src/lib/schema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: CSP와 호환되는 Core 스키마 검증 설정
 */

import { z as zod } from 'zod';

zod.config({ jitless: true });

export { zod };
