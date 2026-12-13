/**
 * 파일명: src/features/catalog/AlertDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 유형별 모달형 알림의 명시적 확인과 본문 인라인 배너 비교
 */

import { Alert } from '@myweb/ui/Alert';
import { AlertDialog } from '@myweb/ui/AlertDialog';
import { Button } from '@myweb/ui/Button';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';

/** 알림 유형 계약 */
interface AlertToneName {
  /** 알림 유형 이름 */
  name: 'info' | 'success' | 'warning' | 'error';
}

/** 알림 프리셋 계약 */
interface AlertPreset {
  /** 알림 유형 */
  tone: AlertToneName['name'];
  /** 여는 버튼 이름 */
  buttonLabel: string;
}

/** 알림 예제 상태 계약 */
interface AlertDemoState {
  /** 대화상자 열림 여부 */
  isOpen: boolean;
  /** 선택한 알림 유형 */
  tone: AlertToneName['name'];
  /** 확인 콜백 기록 */
  confirmedTone: string;
}

const ALERT_PRESET_LIST: readonly AlertPreset[] = [
  { tone: 'info', buttonLabel: '알림 팝업 열기' },
  { tone: 'success', buttonLabel: '성공 알림 열기' },
  { tone: 'warning', buttonLabel: '경고 알림 열기' },
  { tone: 'error', buttonLabel: '오류 알림 열기' },
];

/**
 * @description 유형별 모달형 알림의 명시적 확인과 본문 인라인 배너 비교
 * @returns 알림 팝업·인라인 배너·확인 기록 예제
 * @throws 없음
 */
const AlertDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [alertState, updateAlertState] = useImmer<AlertDemoState>({
    isOpen: false,
    tone: 'info',
    confirmedTone: '',
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 선택한 유형의 알림 팝업 표시
   * @param tone - 표시할 알림 유형
   * @returns 없음
   * @throws 없음
   */
  const handleShowAlert = (tone: AlertToneName['name']): void => {
    updateAlertState((draft) => {
      draft.tone = tone;
      draft.isOpen = true;
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {ALERT_PRESET_LIST.map((preset) => (
          <Button key={preset.tone} type="button" tone="secondary" onClick={() => handleShowAlert(preset.tone)}>
            {preset.buttonLabel}
          </Button>
        ))}
      </div>
      <Alert tone="info">팝업을 열지 않아도 문맥 바로 옆에 인라인 알림을 표시할 수 있습니다.</Alert>
      {alertState.confirmedTone && <Alert tone="success">확인 콜백 기록: {alertState.confirmedTone}</Alert>}
      <AlertDialog
        open={alertState.isOpen}
        title="예제 알림"
        message="하단의 확인 버튼을 눌러 확인 콜백 기록을 남겨 보세요."
        tone={alertState.tone}
        onClose={() => {
          updateAlertState((draft) => {
            draft.isOpen = false;
          });
        }}
        onConfirm={() => {
          updateAlertState((draft) => {
            draft.confirmedTone = draft.tone;
          });
        }}
      />
    </div>
  );
};

export { AlertDocs };
