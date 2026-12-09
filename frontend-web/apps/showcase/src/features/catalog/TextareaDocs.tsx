/**
 * 파일명: src/features/catalog/TextareaDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 줄바꿈을 보존하는 여러 줄 입력과 실시간 문구 미리보기
 */

import { Textarea } from '../../components/Textarea';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 줄바꿈을 보존하는 여러 줄 입력과 실시간 문구 미리보기 */
function TextareaDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ note: '첫 줄\n둘째 줄' }));
  return (
    <div className="space-y-2">
      <Textarea
        id="doc-note"
        label="여러 줄 메모"
        rows={3}
        maxLength={160}
        {...bind(ui, () => uiRef, 'note')}
      />
      <p className="rounded-md bg-page p-3 text-sm whitespace-pre-line text-muted wrap-anywhere">
        {ui.note || '입력한 메모가 여기 표시됩니다.'}
      </p>
    </div>
  );
}

export { TextareaDocs };
