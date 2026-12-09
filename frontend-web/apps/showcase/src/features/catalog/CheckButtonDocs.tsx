/**
 * 파일명: src/features/catalog/CheckButtonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 장식 기호 없이 눌림 상태를 전달하는 토글 버튼 예제
 */

import { CheckButton } from '../../components/CheckButton';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 다시 누르면 해제되며 사각 표시와 aria-pressed로 상태를 전달 */
function CheckButtonDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ checked: false }));
  const uiObj = uiRef.current;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CheckButton
        label="관심 등록"
        checked={ui.checked}
        onChange={(checked) => {
          uiObj.checked = checked;
        }}
      />
      <p role="status" className="text-sm text-muted">
        {ui.checked ? '관심 항목에 추가됨' : '관심 항목에 추가되지 않음'}
      </p>
    </div>
  );
}

export { CheckButtonDocs };
