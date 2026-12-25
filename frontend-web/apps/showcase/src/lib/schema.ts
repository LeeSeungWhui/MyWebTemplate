/**
 * 파일명: src/lib/schema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: CSP와 호환되는 Showcase 스키마 검증 설정
 */

import { z as zod } from 'zod/mini';

// 동적 코드 생성을 차단하고, 문구를 따로 적지 않은 검사도 한국어로 안내한다.
zod.config({ ...zod.locales.ko(), jitless: true });

export { zod };
