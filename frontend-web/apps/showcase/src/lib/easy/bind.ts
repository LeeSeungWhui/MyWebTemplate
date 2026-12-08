/**
 * 파일명: src/lib/easy/bind.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 읽기 스냅샷과 쓰기 참조를 연결하는 한 단계 제어 입력 바인딩
 */

import type { Snapshot } from 'valtio';
import type { EasyObjRef } from './useEasyObjRef';

/** @description 지정한 한 단계 키를 읽으며 입력 이벤트에서만 프록시 수정 */
function bind<T extends object, Key extends keyof T & keyof Snapshot<T>>(
  view: Snapshot<T>,
  editRef: () => EasyObjRef<T>,
  key: Key,
) {
  return {
    value: view[key],
    /** @description 제어 입력 값으로 한 키 갱신 */
    onValueChange: (value: T[Key]) => {
      editRef().current[key] = value;
    },
  };
}

export { bind };
