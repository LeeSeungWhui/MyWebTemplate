/**
 * 파일명: src/components/Tab.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 키보드로 전환하는 탭과 패널
 */

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

type TabItem = { id: string; label: string; content: ReactNode };
type TabProps = { label: string; items: readonly TabItem[] };

const tabClassName =
  'relative -mb-px rounded-t-md border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-surface-subtle/60 hover:text-content aria-selected:border-accent aria-selected:font-semibold aria-selected:text-accent aria-[current=page]:border-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent';

/** @description 선택된 탭만 Tab 순서에 포함하고 방향키와 Home·End로 전환 */
function Tab({ label, items }: TabProps) {
  const listId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const activeId = items.find((item) => item.id === selectedId)?.id ?? items[0]?.id;
  /** @description 방향·경계 키에 대응하는 패널 전환과 포커스 이동 */
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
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
  }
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
            className={tabClassName}
            onClick={() => setSelectedId(item.id)}
            onKeyDown={(event) => move(event, index)}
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
}

export { Tab, tabClassName };
