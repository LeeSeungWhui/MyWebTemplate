/**
 * 파일명: src/lib/schema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: CSP와 호환되는 Showcase 스키마 검증 설정
 */

import { z } from 'zod';

// Disable both Zod's generated validators and its Function capability probe.
z.config({ jitless: true });

export { z };
