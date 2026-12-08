/**
 * 파일명: src/components/Dropdown.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 방향키와 Escape를 지원하는 동작 메뉴
 */

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button';

type MenuItem = { id: string; label: string; onSelect: () => void };
type DropdownProps = { label: string; items: readonly MenuItem[] };

/** @description 포커스를 순환시키고 선택·Escape·외부 포커스 이동 시 정리하는 메뉴 */
function Dropdown({ label, items }: DropdownProps) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [entry, setEntry] = useState<'first' | 'last'>();
  const isOpen = entry !== undefined;

  /** @description 메뉴가 표시된 뒤 첫 번째 또는 마지막 동작에 포커스 */
  useEffect(() => {
    if (!entry) return;
    const itemList = menuRef.current?.querySelectorAll('button');
    if (!itemList?.length) return;
    itemList[entry === 'first' ? 0 : itemList.length - 1].focus();
  }, [entry]);

  /** @description 메뉴 종료와 호출 버튼으로 포커스 복구 */
  function close(): void {
    setEntry(undefined);
    triggerRef.current?.focus();
  }

  /** @description 메뉴 동작 사이의 방향·경계 키 탐색 및 Escape 처리 */
  function move(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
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
  }

  return (
    <div className="relative inline-block">
      <Button
        ref={triggerRef}
        type="button"
        tone="secondary"
        disabled={items.length === 0}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() => {
          if (isOpen) close();
          else setEntry('first');
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          setEntry(event.key === 'ArrowUp' ? 'last' : 'first');
        }}
      >
        {label}
      </Button>
      {isOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute right-0 z-10 grid min-w-[160px] gap-1 rounded-md border border-line bg-surface p-2 shadow-lg"
          onKeyDown={move}
          onBlur={(event) => {
            if (
              event.relatedTarget !== triggerRef.current &&
              !event.currentTarget.contains(event.relatedTarget)
            )
              setEntry(undefined);
          }}
        >
          {items.map((item) => (
            <Button
              key={item.id}
              type="button"
              role="menuitem"
              tone="secondary"
              className="text-left"
              tabIndex={-1}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export { Dropdown };
