/**
 * 파일명: src/lib/easy/useEasyListRef.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 안정 id를 가진 로컬 UI 목록용 Valtio 스냅샷과 편집 참조
 */

import type { Snapshot } from 'valtio';
import { type EasyObjRef, useEasyObjRef } from './useEasyObjRef';

type IdentifiedRow = { id: string | number };

/** @description 컴포넌트별 초기 목록과 단일 쓰기 참조 생성 */
function useEasyListRef<T extends IdentifiedRow>(
  factory: () => T[],
): readonly [Snapshot<T[]>, EasyObjRef<T[]>] {
  return useEasyObjRef(factory);
}

export { useEasyListRef };
