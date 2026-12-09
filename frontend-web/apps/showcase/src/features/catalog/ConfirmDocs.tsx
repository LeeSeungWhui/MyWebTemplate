/**
 * 파일명: src/features/catalog/ConfirmDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 취소 또는 명시적 확인으로 끝나는 안내·경고·위험 확인창의 예제
 */

import { Button } from '../../components/Button';
import { Confirm } from '../../components/Confirm';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const choices = [
  { tone: 'info', label: '확인창 열기' },
  { tone: 'warning', label: '경고 확인창 열기' },
  { tone: 'danger', label: '위험 확인창 열기' },
] as const;

type ConfirmTone = (typeof choices)[number]['tone'];

/** @description 취소 또는 명시적 확인으로 끝나는 안내·경고·위험 확인창의 예제 */
function ConfirmDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    open: false,
    tone: 'info' as ConfirmTone,
    result: '',
  }));
  const uiObj = uiRef.current;

  /** @description 선택한 확인 유형과 대화 활성 상태 기록 */
  function showConfirm(tone: ConfirmTone): void {
    uiObj.tone = tone;
    uiObj.open = true;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {choices.map(({ tone, label }) => (
          <Button key={tone} type="button" tone="secondary" onClick={() => showConfirm(tone)}>
            {label}
          </Button>
        ))}
      </div>
      <Confirm
        open={ui.open}
        title="예제 확인창"
        message="계속하려면 확인을 선택하세요. 취소 또는 Escape는 동작을 실행하지 않습니다."
        tone={ui.tone}
        onClose={() => {
          uiObj.open = false;
        }}
        onConfirm={() => {
          uiObj.result = `${uiObj.tone} 동작을 확인했습니다.`;
        }}
      />
      {ui.result && (
        <p role="status" className="text-sm text-muted">
          {ui.result}
        </p>
      )}
    </div>
  );
}

export { ConfirmDocs };
