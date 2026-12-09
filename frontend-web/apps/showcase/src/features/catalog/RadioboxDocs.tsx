/**
 * 파일명: src/features/catalog/RadioboxDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 연결된 라디오 그룹에서 키보드로 우선순위 하나를 선택하는 예제
 */

import { Radiobox } from '../../components/Radiobox';
import { priorityOptions } from '../../fixtures/overview';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 연결된 라디오 그룹에서 키보드로 우선순위 하나를 선택하는 예제 */
function RadioboxDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ priority: 'normal' }));
  const uiObj = uiRef.current;
  return (
    <Radiobox
      name="catalog-priority"
      label="우선순위 선택"
      value={ui.priority}
      options={priorityOptions}
      onChange={(value) => {
        uiObj.priority = value;
      }}
    />
  );
}

export { RadioboxDocs };
