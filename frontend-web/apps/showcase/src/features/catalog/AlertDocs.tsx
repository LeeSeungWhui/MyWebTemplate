/**
 * 파일명: src/features/catalog/AlertDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 유형별 모달형 알림의 명시적 확인과 본문 인라인 배너 비교
 */

import { Alert } from '../../components/Alert';
import { AlertDialog } from '../../components/AlertDialog';
import { Button } from '../../components/Button';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const alerts = [
  { tone: 'info', button: '알림 팝업 열기' },
  { tone: 'success', button: '성공 알림 열기' },
  { tone: 'warning', button: '경고 알림 열기' },
  { tone: 'error', button: '오류 알림 열기' },
] as const;

type AlertTone = (typeof alerts)[number]['tone'];

/** @description 유형별 모달형 알림의 명시적 확인과 본문 인라인 배너 비교 */
function AlertDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    open: false,
    tone: 'info' as AlertTone,
    confirmed: '',
  }));
  const uiObj = uiRef.current;

  /** @description 선택한 유형의 알림 팝업 표시 */
  function showAlert(tone: AlertTone): void {
    uiObj.tone = tone;
    uiObj.open = true;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {alerts.map(({ tone, button }) => (
          <Button key={tone} type="button" tone="secondary" onClick={() => showAlert(tone)}>
            {button}
          </Button>
        ))}
      </div>
      <Alert tone="info">팝업을 열지 않아도 문맥 바로 옆에 인라인 알림을 표시할 수 있습니다.</Alert>
      {ui.confirmed && <Alert tone="success">확인 콜백 기록: {ui.confirmed}</Alert>}
      <AlertDialog
        open={ui.open}
        title="예제 알림"
        message="하단의 확인 버튼을 눌러 확인 콜백 기록을 남겨 보세요."
        tone={ui.tone}
        onClose={() => {
          uiObj.open = false;
        }}
        onConfirm={() => {
          uiObj.confirmed = uiObj.tone;
        }}
      />
    </div>
  );
}

export { AlertDocs };
