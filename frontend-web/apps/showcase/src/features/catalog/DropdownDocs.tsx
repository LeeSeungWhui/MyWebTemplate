/**
 * 파일명: src/features/catalog/DropdownDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 메뉴 항목 선택과 Escape 이후 트리거 복귀를 확인하는 예제
 */

import { Dropdown } from '../../components/Dropdown';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const actions = [
  { id: 'preview', label: '미리보기 선택' },
  { id: 'review', label: '검토 목록 선택' },
];

/** @description 메뉴 항목 선택과 Escape 이후 트리거 복귀를 확인하는 예제 */
function DropdownDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ selected: '' }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-2">
      <Dropdown
        label="메뉴 열기"
        items={actions.map(({ id, label }) => ({
          id,
          label,
          onSelect: () => {
            uiObj.selected = label;
          },
        }))}
      />
      <p role="status" className="text-sm text-muted">
        {ui.selected ? `선택: ${ui.selected}` : '아직 메뉴를 선택하지 않았습니다.'}
      </p>
    </div>
  );
}

export { DropdownDocs };
