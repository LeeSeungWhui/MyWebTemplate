/**
 * 파일명: src/components/Combobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 한글 조합과 방향키 탐색을 지원하는 입력 후보
 */

import { Input } from '@myweb/ui/Input';
import { type JSX, type KeyboardEvent, type Ref, useEffect, useId } from 'react';
import { useImmer } from 'use-immer';

/** 콤보박스 계약 */
interface ComboboxProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 식별자 */
  id?: string;
  /** 폼 필드 이름 */
  name?: string;
  /** 화면 레이블 */
  label: string;
  /** 자리 표시 문구 */
  placeholder?: string;
  /** 현재 문자열 값 */
  value: string;
  /** 검색할 후보 목록 */
  options: readonly string[];
  /** 입력 차단 여부 */
  disabled?: boolean;
  /** 필드 오류 문구 */
  error?: string;
  /** 접근성 설명 식별자 */
  'aria-describedby'?: string;
  /** 문자열 변경 처리 */
  onValueChange: (value: string) => void;
  /** 포커스 이탈 처리 */
  onBlur?: () => void;
}

/** 콤보박스 탐색 상태 계약 */
interface ComboboxState {
  /** 후보 표시 여부 */
  isOpen: boolean;
  /** 활성 후보 위치 */
  activeIndex: number;
}

/**
 * @description 입력 포커스를 유지하며 후보를 검색·탐색·확정하는 콤보박스
 * @param props - 레이블·값·후보·오류·변경 처리
 * @returns 한글 IME와 방향키 탐색을 지원하는 입력 후보
 * @throws 없음
 */
const Combobox = ({
  ref,
  id: providedId,
  name,
  label,
  placeholder,
  value,
  options,
  disabled,
  error,
  'aria-describedby': describedBy,
  onValueChange,
  onBlur,
}: ComboboxProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const generatedId = useId();
  const inputId = providedId ?? generatedId;
  const listId = `${inputId}-list`;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [comboboxState, updateComboboxState] = useImmer<ComboboxState>({ isOpen: false, activeIndex: -1 });
  const optionList = options.filter((option) => option.toLowerCase().includes(value.toLowerCase()));
  const hasActive =
    comboboxState.isOpen && comboboxState.activeIndex >= 0 && comboboxState.activeIndex < optionList.length;
  const activeOptionId = hasActive ? `${listId}-${comboboxState.activeIndex}` : undefined;

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 포커스를 입력에 둔 채 후보 탐색 상태 제거
   * @returns 없음
   * @throws 없음
   */
  const closeCombobox = (): void => {
    updateComboboxState((draft) => {
      draft.isOpen = false;
      draft.activeIndex = -1;
    });
  };

  /**
   * @description 포인터와 키보드에 공통인 후보 확정
   * @param option - 확정한 후보 문자열
   * @returns 없음
   * @throws 없음
   */
  const chooseOption = (option: string): void => {
    onValueChange(option);
    closeCombobox();
  };

  /**
   * @description IME 확정 키를 보존하며 키보드 탐색·확정·취소
   * @param event - 입력 키 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Escape' && comboboxState.isOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeCombobox();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && optionList.length) {
      event.preventDefault();
      updateComboboxState((draft) => {
        draft.isOpen = true;
        const previousIndex = draft.activeIndex <= 0 ? optionList.length - 1 : draft.activeIndex - 1;
        draft.activeIndex = event.key === 'ArrowDown' ? (draft.activeIndex + 1) % optionList.length : previousIndex;
      });
    } else if (event.key === 'Enter' && hasActive) {
      event.preventDefault();
      chooseOption(optionList[comboboxState.activeIndex]);
    }
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 키보드로 활성화된 후보를 스크롤 영역 안에 표시 */
  useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    // 입력과 장식을 같은 그리드 행에 두어 오류 문구가 위치에 영향을 주지 않게 한다.
    <div className="relative grid min-w-0 grid-cols-1 gap-y-1.5 [&>div:first-child]:contents [&>div:first-child>label]:row-start-1 [&>div:first-child>p]:row-start-3">
      <Input
        id={inputId}
        name={name}
        role="combobox"
        aria-describedby={describedBy}
        aria-autocomplete="list"
        aria-expanded={comboboxState.isOpen}
        aria-controls={comboboxState.isOpen ? listId : undefined}
        aria-activedescendant={activeOptionId}
        ref={ref}
        autoComplete="off"
        label={label}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        error={error}
        onValueChange={(nextValue) => {
          onValueChange(nextValue);
          updateComboboxState((draft) => {
            draft.activeIndex = -1;
            draft.isOpen = true;
          });
        }}
        onFocus={() => {
          updateComboboxState((draft) => {
            draft.isOpen = true;
          });
        }}
        onBlur={() => {
          closeCombobox();
          onBlur?.();
        }}
        onKeyDown={handleKeyDown}
        className="col-start-1 row-start-2 pr-9"
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none col-start-1 row-start-2 -mt-0.5 mr-3.5 size-2 self-center justify-self-end text-muted motion-safe:transition-transform after:block after:size-2 after:rotate-45 after:border-r-2 after:border-b-2 after:border-current ${comboboxState.isOpen ? 'rotate-180' : ''}`}
      />
      {comboboxState.isOpen && (
        <div className="absolute inset-x-0 top-full z-20 col-start-1 row-start-2 row-end-3 mt-1.5 max-h-[13.75rem] overflow-y-auto rounded-lg border border-line bg-surface p-1.5 shadow-lg">
          <div id={listId} role="listbox" aria-label={label} className="grid">
            {optionList.map((option, optionIndex) => (
              <button
                key={option}
                id={`${listId}-${optionIndex}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={comboboxState.activeIndex === optionIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseOption(option)}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-content wrap-break-word transition-colors hover:bg-surface-subtle aria-selected:bg-accent-soft aria-selected:font-semibold aria-selected:text-accent"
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
};

export { Combobox };
