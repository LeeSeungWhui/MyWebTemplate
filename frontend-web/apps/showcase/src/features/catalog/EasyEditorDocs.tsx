/**
 * 파일명: src/features/catalog/EasyEditorDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제어 입력과 서식 미리보기·실행취소·초기화를 검사하는 예제
 */

import { EasyEditor } from '../../components/EasyEditor';
import { editorSeed } from '../../fixtures/overview';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 제어 입력과 서식 미리보기·실행취소·초기화를 검사하는 예제 */
function EasyEditorDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ note: editorSeed }));
  const uiObj = uiRef.current;
  return (
    <EasyEditor
      label="카탈로그 편집기"
      initial={editorSeed}
      value={ui.note}
      onChange={(next) => {
        uiObj.note = next;
      }}
    />
  );
}

export { EasyEditorDocs };
