/**
 * 파일명: src/components/Combobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 한글 조합과 방향키 탐색을 지원하는 입력 후보
 */

import { type KeyboardEvent, useId } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';
import { Input } from './Input';

type ComboboxProps = {
  name?: string;
  label: string;
  value: string;
  options: readonly string[];
  onValueChange: (value: string) => void;
  error?: string;
};

/** @description 입력 포커스를 유지하며 후보를 검색·탐색·확정하는 콤보박스 */
function Combobox({ name, label, value, options, onValueChange, error }: ComboboxProps) {
  const inputId = useId();
  const listId = `${inputId}-list`;
  const [ui, uiRef] = useEasyObjRef(() => ({ isOpen: false, index: -1 }));
  const uiObj = uiRef.current;
  const optionList = options.filter((option) => option.toLowerCase().includes(value.toLowerCase()));
  const hasActive = ui.isOpen && ui.index >= 0 && ui.index < optionList.length;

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
    <div className="relative min-w-0">
      <Input
        id={inputId}
        name={name}
        label={label}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={ui.isOpen}
        aria-controls={ui.isOpen ? listId : undefined}
        aria-activedescendant={hasActive ? `${listId}-${ui.index}` : undefined}
        value={value}
        error={error}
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
      {ui.isOpen && (
        <div className="absolute inset-x-0 z-10 mt-1 rounded-md border border-line bg-surface p-1 shadow-md">
          <div id={listId} role="listbox" aria-label={label} className="grid">
            {optionList.map((option, index) => (
              <button
                key={option}
                id={`${listId}-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={ui.index === index}
                className="min-h-9 px-2 text-left hover:bg-page aria-selected:bg-page aria-selected:font-semibold"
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
