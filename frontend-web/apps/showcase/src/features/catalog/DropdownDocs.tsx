/**
 * 파일명: src/features/catalog/DropdownDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 메뉴 항목 선택과 Escape 이후 트리거 복귀를 확인하는 예제
 */

import { Dropdown } from '@myweb/ui/Dropdown';
import { type JSX, useState } from 'react';

/** 드롭다운 동작 계약 */
interface DropdownAction {
  /** 안정 동작 식별자 */
  id: string;
  /** 메뉴 표시 이름 */
  label: string;
}

const DROPDOWN_ACTION_LIST: readonly DropdownAction[] = [
  { id: 'preview', label: '미리보기 선택' },
  { id: 'review', label: '검토 목록 선택' },
];

/**
 * @description 메뉴 항목 선택과 Escape 이후 트리거 복귀를 확인하는 예제
 * @returns 메뉴와 선택 결과 안내
 * @throws 없음
 */
const DropdownDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [selectedLabel, setSelectedLabel] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-2">
      <Dropdown
        label="메뉴 열기"
        items={DROPDOWN_ACTION_LIST.map((action) => ({
          id: action.id,
          label: action.label,
          onSelect: () => setSelectedLabel(action.label),
        }))}
      />
      <p role="status" className="text-sm text-muted">
        {selectedLabel ? `선택: ${selectedLabel}` : '아직 메뉴를 선택하지 않았습니다.'}
      </p>
    </div>
  );
};

export { DropdownDocs };
