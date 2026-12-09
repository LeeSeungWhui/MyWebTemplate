/**
 * 파일명: src/features/catalog/ComboboxDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 팀 이름 검색과 한글 입력 및 키보드 옵션 선택 예제
 */

import { Combobox } from '../../components/Combobox';
import { channelOptions } from '../../fixtures/overview';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 팀 이름 검색과 한글 입력 및 키보드 옵션 선택 예제 */
function ComboboxDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ team: '' }));
  return (
    <div className="space-y-2">
      <Combobox
        label="예제 팀 검색"
        placeholder="팀 이름을 검색해 주세요"
        options={channelOptions}
        {...bind(ui, () => uiRef, 'team')}
      />
      <p className="text-sm text-muted">방향키로 항목을 탐색하고 Enter로 선택할 수 있습니다.</p>
    </div>
  );
}

export { ComboboxDocs };
