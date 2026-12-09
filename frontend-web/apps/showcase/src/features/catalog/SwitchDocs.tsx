/**
 * 파일명: src/features/catalog/SwitchDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 설정의 켜짐·꺼짐을 키보드와 포인터로 전환하는 예제
 */

import { Switch } from '../../components/Switch';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 설정의 켜짐·꺼짐을 키보드와 포인터로 전환하는 예제 */
function SwitchDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ reminders: true }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-2">
      <Switch
        id="doc-reminders"
        label="작업 리마인더"
        checked={ui.reminders}
        onValueChange={(next) => {
          uiObj.reminders = next;
        }}
      />
      <p role="status" className="text-sm text-muted">
        리마인더 {ui.reminders ? '켜짐' : '꺼짐'}
      </p>
    </div>
  );
}

export { SwitchDocs };
