/**
 * 파일명: src/features/catalog/ToastDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 여섯 위치에 단일 알림을 띄우고 닫는 네 가지 상태의 예제
 */

import { Button } from '../../components/Button';
import { Select } from '../../components/Select';
import { Toast } from '../../components/Toast';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { demoToastMessage } from './catalogCopy';

const positions = [
  { value: 'top-left', label: '상단 왼쪽' },
  { value: 'top-center', label: '상단 가운데' },
  { value: 'top-right', label: '상단 오른쪽' },
  { value: 'bottom-left', label: '하단 왼쪽' },
  { value: 'bottom-center', label: '하단 가운데' },
  { value: 'bottom-right', label: '하단 오른쪽' },
] as const;
const toasts = [
  { tone: 'info', label: '토스트 열기', message: demoToastMessage },
  { tone: 'success', label: '성공 토스트', message: '변경 내용을 확인했습니다.' },
  { tone: 'warning', label: '경고 토스트', message: '변경 전에 검토해 주세요.' },
  { tone: 'error', label: '오류 토스트', message: '오류 상태 미리보기입니다.' },
] as const;

type ToastPosition = (typeof positions)[number]['value'];
type ToastTone = (typeof toasts)[number]['tone'];

/** @description 여섯 위치에 단일 알림을 띄우고 닫는 네 가지 상태의 예제 */
function ToastDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    tone: 'info' as ToastTone,
    position: 'bottom-right' as ToastPosition,
    message: undefined as string | undefined,
  }));
  const uiObj = uiRef.current;

  /** @description 제어 선택에서 허용된 토스트 위치 갱신 */
  function selectPosition(value: string): void {
    const next = positions.find((position) => position.value === value);
    if (next) uiObj.position = next.value;
  }

  /** @description 지금 표시할 토스트 하나를 지정한 유형으로 교체 */
  function showToast(tone: ToastTone, message: string): void {
    uiObj.tone = tone;
    uiObj.message = message;
  }

  return (
    <div className="space-y-3">
      <Select
        id="doc-toast-position"
        label="토스트 표시 위치"
        value={ui.position}
        options={positions}
        onValueChange={selectPosition}
      />
      <div className="flex flex-wrap gap-2">
        {toasts.map(({ tone, label, message }) => (
          <Button
            key={tone}
            type="button"
            tone="secondary"
            onClick={() => showToast(tone, message)}
          >
            {label}
          </Button>
        ))}
      </div>
      <Toast
        message={ui.message}
        tone={ui.tone}
        position={ui.position}
        onClose={() => {
          uiObj.message = undefined;
        }}
      />
    </div>
  );
}

export { ToastDocs };
