/**
 * 파일명: src/components/EasyEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 서식 도구와 HTML 주입 없는 리치 미리보기
 */

import { Button } from '@myweb/ui/Button';
import { FieldFrame } from '@myweb/ui/FieldFrame';
import { fieldDescription } from '@myweb/ui/fieldDescription';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { type JSX, type Ref, useId, useRef } from 'react';
import { useImmer } from 'use-immer';
import { formatInlineText } from '../lib/inlineFormat.tsx';
import { EditorTextarea } from './controls/EditorTextarea.tsx';
import { parsePreviewLines } from './previewLines.ts';

/** 편집기 계약 */
interface EasyEditorProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLTextAreaElement>;
  /** 연결 식별자 */
  id?: string;
  /** 화면 레이블 */
  label: string;
  /** 폼 필드 이름 */
  name?: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 접근성 설명 식별자 */
  describedBy?: string;
  /** 초기화 기준 원문 */
  initial: string;
  /** 현재 제어 원문 */
  value: string;
  /** 원문 변경 처리 */
  onChange: (value: string) => void;
  /** 포커스 이탈 처리 */
  onBlur?: () => void;
}

/** 서식 도구 계약 */
interface FormatTool {
  /** 버튼 이름 */
  label: string;
  /** 선택 앞에 붙일 문법 */
  prefix: string;
  /** 선택 뒤에 붙일 문법 */
  suffix: string;
}

const FORMAT_TOOL_LIST: readonly FormatTool[] = [
  { label: '굵게', prefix: '**', suffix: '**' },
  { label: '기울임', prefix: '*', suffix: '*' },
  { label: '제목', prefix: '# ', suffix: '' },
  { label: '목록', prefix: '- ', suffix: '' },
  { label: '코드', prefix: '`', suffix: '`' },
];

/**
 * @description 선택 텍스트의 서식 적용·실행 취소·초기화 및 안전한 미리보기
 * @param props - 식별자·레이블·원문·변경 처리
 * @returns 서식 도구와 미리보기가 있는 제어 편집기
 * @throws 없음
 */
const EasyEditor = ({
  ref,
  id: providedId,
  label,
  name,
  error,
  describedBy,
  initial,
  value,
  onChange,
  onBlur,
}: EasyEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const generatedId = useId();
  const editorId = providedId ?? generatedId;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [historyList, updateHistoryList] = useImmer<string[]>([]);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const editorRef = useRef<HTMLTextAreaElement>(null);

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 변화만 실행 취소 기록에 반영
   * @param nextValue - 다음 편집 원문
   * @returns 없음
   * @throws 없음
   */
  const handleUpdate = (nextValue: string): void => {
    if (nextValue === value) return;
    updateHistoryList((draft) => {
      if (draft.length >= 50) draft.shift();
      draft.push(value);
    });
    onChange(nextValue);
  };

  /**
   * @description 마지막 편집 복원
   * @returns 없음
   * @throws 없음
   */
  const handleUndo = (): void => {
    const previousValue = historyList.at(-1);
    if (previousValue === undefined) return;
    updateHistoryList((draft) => {
      draft.pop();
    });
    onChange(previousValue);
  };

  /**
   * @description 텍스트 선택 범위 또는 현재 줄에 서식 적용
   * @param prefix - 선택 앞에 붙일 문법
   * @param suffix - 선택 뒤에 붙일 문법
   * @returns 없음
   * @throws 없음
   */
  const handleFormat = (prefix: string, suffix: string): void => {
    const input = editorRef.current;
    if (!input) return;
    const start = !suffix ? value.lastIndexOf('\n', input.selectionStart - 1) + 1 : input.selectionStart;
    const end = input.selectionEnd;
    const selectionText = value.slice(start, end) || '내용';
    handleUpdate(value.slice(0, start) + prefix + selectionText + suffix + value.slice(end));
    input.focus();
    requestAnimationFrame(() =>
      input.setSelectionRange(start + prefix.length, start + prefix.length + selectionText.length),
    );
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <FieldFrame id={editorId} label={label} error={error}>
      <section aria-label={label} className={`min-w-0 ${surfaceClassName}`}>
        <fieldset className="flex flex-wrap items-center gap-1.5 rounded-t-[0.6875rem] border-b border-line bg-surface-subtle px-3 py-2">
          <legend className="sr-only">서식 도구</legend>
          {FORMAT_TOOL_LIST.map((tool) => (
            <Button
              key={tool.label}
              type="button"
              size="sm"
              tone="secondary"
              onClick={() => handleFormat(tool.prefix, tool.suffix)}
            >
              {tool.label}
            </Button>
          ))}
          <span aria-hidden="true" className="mx-1 h-5 w-[0.0625rem] bg-line" />
          <Button type="button" size="sm" tone="secondary" disabled={historyList.length === 0} onClick={handleUndo}>
            실행취소
          </Button>
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={value === initial}
            onClick={() => handleUpdate(initial)}
          >
            초기화
          </Button>
        </fieldset>
        <div className="grid min-w-0 divide-y divide-line desktop:grid-cols-2 desktop:divide-x desktop:divide-y-0">
          <div className="min-w-0 p-4">
            <EditorTextarea
              id={editorId}
              name={name}
              error={error}
              value={value}
              rows={5}
              maxLength={2000}
              describedBy={fieldDescription(editorId, error, describedBy)}
              ref={(element) => {
                editorRef.current = element;
                if (typeof ref === 'function') return ref(element);
                if (ref) ref.current = element;
              }}
              onValueChange={handleUpdate}
              onBlur={onBlur}
            />
          </div>
          <section aria-label="편집 미리보기" className="min-w-0 space-y-2 p-4 wrap-anywhere">
            <p className="text-xs font-semibold tracking-normal text-muted">미리보기</p>
            {parsePreviewLines(value).map((line) => {
              if (line.kind === 'heading')
                return (
                  <h3 key={line.id} className="font-semibold text-heading">
                    {formatInlineText(line.content)}
                  </h3>
                );
              if (line.kind === 'list')
                return (
                  <ul key={line.id} className="list-inside list-disc">
                    <li>{formatInlineText(line.content)}</li>
                  </ul>
                );
              return <p key={line.id}>{formatInlineText(line.content)}</p>;
            })}
          </section>
        </div>
      </section>
    </FieldFrame>
  );
};

export { EasyEditor };
