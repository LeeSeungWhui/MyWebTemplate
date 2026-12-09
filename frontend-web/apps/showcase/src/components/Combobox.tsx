/**
 * 파일명: src/components/Combobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 한글 조합과 방향키 탐색을 지원하는 입력 후보
 */

import { Input } from '@myweb/ui/Input';
import { type KeyboardEvent, useEffect, useId } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

type ComboboxProps = {
  name?: string;
  label: string;
  placeholder?: string;
  value: string;
  options: readonly string[];
  onValueChange: (value: string) => void;
  error?: string;
};

/** @description 입력 포커스를 유지하며 후보를 검색·탐색·확정하는 콤보박스 */
function Combobox({
  name,
  label,
  placeholder,
  value,
  options,
  onValueChange,
  error,
}: ComboboxProps) {
  const inputId = useId();
  const listId = `${inputId}-list`;
  const [ui, uiRef] = useEasyObjRef(() => ({ isOpen: false, index: -1 }));
  const uiObj = uiRef.current;
  const optionList = options.filter((option) => option.toLowerCase().includes(value.toLowerCase()));
  const hasActive = ui.isOpen && ui.index >= 0 && ui.index < optionList.length;
  const activeOptionId = hasActive ? `${listId}-${ui.index}` : undefined;

  /** @description 키보드로 활성화된 후보를 스크롤 영역 안에 표시 */
  useEffect(() => {
    if (activeOptionId)
      document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  /** @description 포커스를 입력에 둔 채 후보 탐색 상태 제거 */
  function close(): void {
    uiObj.isOpen = false;
    uiObj.index = -1;
  }

  /** @description 포인터와 키보드에 공통인 후보 확정 */
  function choose(option: string): void {
    onValueChange(option);
    close();
  }

  /** @description IME 확정 키를 보존하며 키보드 탐색·확정·취소 */
  function navigate(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Escape' && ui.isOpen) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && optionList.length) {
      event.preventDefault();
      uiObj.isOpen = true;
      const previousIndex = ui.index <= 0 ? optionList.length - 1 : ui.index - 1;
      uiObj.index = event.key === 'ArrowDown' ? (ui.index + 1) % optionList.length : previousIndex;
    } else if (event.key === 'Enter' && hasActive) {
      event.preventDefault();
      choose(optionList[ui.index]);
    }
  }

  return (
    // 입력과 장식을 같은 그리드 행에 두어 오류 문구가 위치에 영향을 주지 않게 한다.
    <div className="relative grid min-w-0 grid-cols-1 gap-y-1.5 [&>div:first-child]:contents [&>div:first-child>label]:row-start-1 [&>div:first-child>p]:row-start-3">
      <Input
        id={inputId}
        name={name}
        label={label}
        placeholder={placeholder}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={ui.isOpen}
        aria-controls={ui.isOpen ? listId : undefined}
        aria-activedescendant={activeOptionId}
        value={value}
        error={error}
        className="col-start-1 row-start-2 pr-9"
        onValueChange={(text) => {
          onValueChange(text);
          uiObj.index = -1;
          uiObj.isOpen = true;
        }}
        onFocus={() => {
          uiObj.isOpen = true;
        }}
        onBlur={close}
        onKeyDown={navigate}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none col-start-1 row-start-2 -mt-0.5 mr-3.5 size-2 self-center justify-self-end text-muted motion-safe:transition-transform after:block after:size-2 after:rotate-45 after:border-r-2 after:border-b-2 after:border-current ${ui.isOpen ? 'rotate-180' : ''}`}
      />
      {ui.isOpen && (
        <div className="absolute inset-x-0 top-full z-20 col-start-1 row-start-2 row-end-3 mt-1.5 max-h-[220px] overflow-y-auto rounded-lg border border-line bg-surface p-1.5 shadow-lg">
          <div id={listId} role="listbox" aria-label={label} className="grid">
            {optionList.map((option, index) => (
              <button
                key={option}
                id={`${listId}-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={ui.index === index}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-content wrap-break-word transition-colors hover:bg-surface-subtle aria-selected:bg-accent-soft aria-selected:font-semibold aria-selected:text-accent"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option}
              </button>
            ))}
          </div>
          {optionList.length === 0 && (
            <p role="status" className="p-2 text-sm text-muted">
              일치하는 항목이 없습니다.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export { Combobox };
