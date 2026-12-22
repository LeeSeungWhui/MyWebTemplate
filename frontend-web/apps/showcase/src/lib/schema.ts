/**
 * 파일명: src/lib/schema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: CSP와 호환되는 Showcase 스키마 검증 설정
 */

import { z as zod } from 'zod/mini';

// 동적 코드 생성을 차단하고 기존 기본 영문 오류 메시지를 유지한다.
zod.config({ ...zod.locales.en(), jitless: true });

export { zod };
