/**
 * 파일명: src/components/EasyEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 서식 도구와 HTML 주입 없는 리치 미리보기
 */

import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/Card';
import { FieldFrame, fieldDescription } from '@myweb/ui/FieldFrame';
import { type ReactNode, useId, useRef } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

type EasyEditorProps = {
  label: string;
  name?: string;
  error?: string;
  initial: string;
  value: string;
  onChange: (value: string) => void;
};
const formatList = [
  { label: '굵게', prefix: '**', suffix: '**' },
  { label: '기울임', prefix: '*', suffix: '*' },
  { label: '제목', prefix: '# ', suffix: '' },
  { label: '목록', prefix: '- ', suffix: '' },
  { label: '코드', prefix: '`', suffix: '`' },
];

/** @description 승인된 인라인 문법만 안전한 React 노드로 변환 */
function inlineText(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((fragment, index) => {
    if (index % 2 === 0) return fragment;
    const key = `${index}:${fragment}`;
    if (fragment.length > 4 && fragment.startsWith('**') && fragment.endsWith('**'))
      return <strong key={key}>{fragment.slice(2, -2)}</strong>;
    if (fragment.startsWith('*') && fragment.endsWith('*') && fragment.length > 2)
      return <em key={key}>{fragment.slice(1, -1)}</em>;
    if (fragment.startsWith('`') && fragment.endsWith('`') && fragment.length > 2)
      return (
        <code key={key} className="rounded-md bg-page px-1 font-mono">
          {fragment.slice(1, -1)}
        </code>
      );
    return fragment;
  });
}

/** @description 선택 텍스트의 서식 적용·실행 취소·초기화 및 안전한 미리보기 */
function EasyEditor({ label, name, error, initial, value, onChange }: EasyEditorProps) {
  const id = useId();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [history, historyRef] = useEasyObjRef(() => ({ entries: [] as string[] }));
  const historyObj = historyRef.current;

  /** @description 변화만 실행 취소 기록에 반영 */
  function update(next: string): void {
    if (next === value) return;
    if (historyObj.entries.length >= 50) historyObj.entries.shift();
    historyObj.entries.push(value);
    onChange(next);
  }

  /** @description 마지막 편집 복원 */
  function undo(): void {
    const previous = historyObj.entries.pop();
    if (previous !== undefined) onChange(previous);
  }

  /** @description 텍스트 선택 범위 또는 현재 줄에 서식 적용 */
  function format(prefix: string, suffix: string): void {
    const input = editorRef.current;
    if (!input) return;
    const lineFormat = !suffix;
    const start = lineFormat
      ? value.lastIndexOf('\n', input.selectionStart - 1) + 1
      : input.selectionStart;
    const end = input.selectionEnd;
    const selection = value.slice(start, end) || '내용';
    update(value.slice(0, start) + prefix + selection + suffix + value.slice(end));
    input.focus();
    requestAnimationFrame(() =>
      input.setSelectionRange(start + prefix.length, start + prefix.length + selection.length),
    );
  }

  return (
    <FieldFrame id={id} label={label} error={error}>
      <section aria-label={label} className={`min-w-0 ${surfaceClassName}`}>
        <fieldset className="flex flex-wrap items-center gap-1.5 rounded-t-[11px] border-b border-line bg-surface-subtle px-3 py-2">
          <legend className="sr-only">서식 도구</legend>
          {formatList.map((entry) => (
            <Button
              key={entry.label}
              type="button"
              size="sm"
              tone="secondary"
              onClick={() => format(entry.prefix, entry.suffix)}
            >
              {entry.label}
            </Button>
          ))}
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={history.entries.length === 0}
            onClick={undo}
          >
            실행취소
          </Button>
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={value === initial}
            onClick={() => update(initial)}
          >
            초기화
          </Button>
        </fieldset>
        <div className="grid min-w-0 divide-y divide-line desktop:grid-cols-2 desktop:divide-x desktop:divide-y-0">
          <div className="min-w-0 p-4">
            <textarea
              id={id}
              name={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={fieldDescription(id, error)}
              ref={editorRef}
              rows={5}
              value={value}
              maxLength={2000}
              className="block w-full resize-y rounded-md border border-control bg-surface p-3 text-base text-content focus:border-accent aria-invalid:border-danger tablet:text-sm"
              onChange={(event) => update(event.currentTarget.value)}
            />
          </div>
          <section aria-label="편집 미리보기" className="min-w-0 space-y-2 p-4 wrap-anywhere">
            <p className="text-xs font-semibold tracking-normal text-muted">미리보기</p>
            {value.split('\n').map((line, index) => {
              const key = `${index}:${line}`;
              if (line.startsWith('# '))
                return (
                  <h3 key={key} className="font-semibold text-heading">
                    {inlineText(line.slice(2))}
                  </h3>
                );
              if (line.startsWith('- '))
                return (
                  <ul key={key} className="list-inside list-disc">
                    <li>{inlineText(line.slice(2))}</li>
                  </ul>
                );
              if (line) return <p key={key}>{inlineText(line)}</p>;
              return null;
            })}
          </section>
        </div>
      </section>
    </FieldFrame>
  );
}

export { EasyEditor };
