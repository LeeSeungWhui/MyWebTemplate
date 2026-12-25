/**
 * 파일명: src/components/Dropdown.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 방향키와 Escape를 지원하는 동작 메뉴
 */

import { type JSX, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button.tsx';

/** 메뉴 동작 계약 */
interface MenuItem {
  /** 동작 식별자 */
  id: string;
  /** 표시 문구 */
  label: string;
  /** 선택 처리 */
  onSelect: () => void;
}

/** 동작 메뉴 계약 */
interface DropdownProps {
  /** 메뉴 접근 가능 이름 */
  label: string;
  /** 표시할 동작 목록 */
  items: readonly MenuItem[];
  /** 메뉴 정렬 방향 */
  align?: 'left' | 'right';
}

/**
 * @description 포커스를 순환시키고 선택·Escape·외부 포커스 이동 시 정리하는 메뉴
 * @param props - 메뉴 이름·동작 목록·정렬 방향
 * @returns 호출 버튼과 동작 메뉴
 * @throws 없음
 */
const Dropdown = ({ label, items, align = 'left' }: DropdownProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [entry, setEntry] = useState<'first' | 'last'>();
  const isOpen = entry !== undefined;

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 메뉴 종료와 호출 버튼으로 포커스 복구
   * @returns 없음
   * @throws 없음
   */
  const handleClose = (): void => {
    setEntry(undefined);
    triggerRef.current?.focus();
  };

  /**
   * @description 메뉴 동작 사이의 방향·경계 키 탐색 및 Escape 처리
   * @param event - 메뉴 키보드 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleClose();
      return;
    }
    const itemList = Array.from(event.currentTarget.querySelectorAll('button'));
    const focused = document.activeElement;
    const index = focused instanceof HTMLButtonElement ? itemList.indexOf(focused) : -1;
    let nextIndex: number;
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % itemList.length;
    else if (event.key === 'ArrowUp') nextIndex = (index + itemList.length - 1) % itemList.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = itemList.length - 1;
    else return;
    event.preventDefault();
    itemList[nextIndex]?.focus();
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 메뉴가 표시된 뒤 첫 번째 또는 마지막 동작에 포커스 */
  useEffect(() => {
    if (!entry) return;
    const itemList = menuRef.current?.querySelectorAll('button');
    if (!itemList?.length) return;
    itemList[entry === 'first' ? 0 : itemList.length - 1].focus();
  }, [entry]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="relative inline-block">
      <Button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        ref={triggerRef}
        disabled={items.length === 0}
        onClick={() => {
          if (isOpen) handleClose();
          else setEntry('first');
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          setEntry(event.key === 'ArrowUp' ? 'last' : 'first');
        }}
      >
        {label}
        <span
          aria-hidden="true"
          className={`-mt-0.5 size-2 transition-transform after:block after:size-2 after:rotate-45 after:border-r-2 after:border-b-2 after:border-current ${isOpen ? 'rotate-180' : ''}`}
        />
      </Button>
      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          ref={menuRef}
          onKeyDown={handleMenuKeyDown}
          onBlur={(event) => {
            if (event.relatedTarget !== triggerRef.current && !event.currentTarget.contains(event.relatedTarget))
              setEntry(undefined);
          }}
          className={`absolute z-10 mt-1.5 min-w-[11.25rem] rounded-lg border border-line bg-surface p-1.5 shadow-lg ${align === 'left' ? 'left-0' : 'right-0'}`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                handleClose();
                item.onSelect();
              }}
              className="flex w-full items-center rounded-md px-3 py-2 text-left text-sm text-content transition-colors hover:bg-surface-subtle hover:text-accent focus-visible:bg-surface-subtle focus-visible:text-accent"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export type { DropdownProps, MenuItem };
export { Dropdown };
