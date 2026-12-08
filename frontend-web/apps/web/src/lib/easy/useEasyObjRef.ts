/**
 * 파일명: src/lib/easy/useEasyObjRef.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 렌더 스냅샷과 인스턴스별 이벤트 쓰기 프록시의 분리
 */

import { useState } from 'react';
import { proxy, type Snapshot, useSnapshot } from 'valtio';

type EasyObjRef<T extends object> = { readonly current: T };

/** @description 지연 초기화한 Valtio 프록시와 제어 입력용 동기 스냅샷 */
function useEasyObjRef<T extends object>(factory: () => T): readonly [Snapshot<T>, EasyObjRef<T>] {
  const [instance] = useState(() => {
    const source = proxy(factory());
    return { source, edit: { current: source } };
  });
  const view = useSnapshot(instance.source, { sync: true });
  return [view, instance.edit];
}

export type { EasyObjRef };
export { useEasyObjRef };
