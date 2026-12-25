/**
 * 파일명: src/components/Tab.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 키보드로 전환하는 탭과 패널
 */

import { type JSX, type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { tabClassName } from './tabClassName.ts';

/** 탭 하나의 표시 계약 */
interface TabItem {
  /** 탭 식별자 */
  id: string;
  /** 탭 이름 */
  label: string;
  /** 연결된 패널 내용 */
  content: ReactNode;
}

/** 탭 목록 계약 */
interface TabProps {
  /** 탭 목록의 접근 가능 이름 */
  label: string;
  /** 표시할 탭 목록 */
  items: readonly TabItem[];
}

/**
 * @description 선택된 탭만 Tab 순서에 포함하고 방향키와 Home·End로 전환
 * @param props - 탭 목록 이름과 항목
 * @returns 탭 목록과 연결된 패널
 * @throws 없음
 */
const Tab = ({ label, items }: TabProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const listId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const activeId = items.find((item) => item.id === selectedId)?.id ?? items[0]?.id;

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 방향·경계 키에 대응하는 패널 전환과 포커스 이동
   * @param event - 탭 버튼 키보드 이벤트
   * @param index - 현재 탭 순서
   * @returns 없음
   * @throws 없음
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    let nextIndex: number;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index + items.length - 1) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else return;
    event.preventDefault();
    const nextId = items[nextIndex].id;
    setSelectedId(nextId);
    document.getElementById(`${listId}-tab-${nextId}`)?.focus();
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 border-b border-line">
        {items.map((item, index) => (
          <button
            key={item.id}
            id={`${listId}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-controls={`${listId}-panel-${item.id}`}
            aria-selected={item.id === activeId}
            tabIndex={item.id === activeId ? 0 : -1}
            onClick={() => setSelectedId(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={tabClassName}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          id={`${listId}-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`${listId}-tab-${item.id}`}
          hidden={item.id !== activeId}
          tabIndex={item.id === activeId ? 0 : -1}
          className="pt-3 text-sm text-content"
        >
          {item.content}
        </div>
      ))}
    </div>
  );
};

export type { TabItem, TabProps };
export { Tab };
