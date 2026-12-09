/**
 * 파일명: src/features/catalog/CheckboxDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 개별 동의와 비활성 체크박스의 네이티브 상태 비교
 */

import { Checkbox } from '../../components/Checkbox';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 개별 동의와 비활성 체크박스의 네이티브 상태 비교 */
function CheckboxDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ agreed: false }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-2">
      <Checkbox
        id="doc-agreement"
        label="미리보기 수신에 동의"
        checked={ui.agreed}
        onValueChange={(agreed) => {
          uiObj.agreed = agreed;
        }}
      />
      <Checkbox
        id="doc-required-policy"
        label="필수 정책 확인 (변경 불가)"
        checked
        disabled
        onValueChange={(agreed) => {
          uiObj.agreed = agreed;
        }}
      />
      <p role="status" className="text-sm text-muted">
        {ui.agreed ? '선택됨' : '선택되지 않음'}
      </p>
    </div>
  );
}

export { CheckboxDocs };
