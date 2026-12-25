/**
 * 파일명: src/features/catalog/ToastDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 여섯 위치에 단일 알림을 띄우고 닫는 네 가지 상태의 예제
 */

import { Button } from '@myweb/ui/Button';
import { Select } from '@myweb/ui/Select';
import { Toast } from '@myweb/ui/Toast';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';
import { demoToastMessage } from './catalogCopy.ts';

/** 토스트 위치 계약 */
interface ToastPositionName {
  /** 화면 기준 위치 */
  name: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
}

/** 토스트 유형 계약 */
interface ToastToneName {
  /** 알림 유형 */
  name: 'info' | 'success' | 'warning' | 'error';
}

/** 토스트 위치 선택지 계약 */
interface ToastPositionOption {
  /** 위치 값 */
  value: ToastPositionName['name'];
  /** 화면 표시 이름 */
  label: string;
}

/** 토스트 프리셋 계약 */
interface ToastPreset {
  /** 알림 유형 */
  tone: ToastToneName['name'];
  /** 여는 버튼 이름 */
  label: string;
  /** 표시할 메시지 */
  message: string;
}

/** 토스트 예제 상태 계약 */
interface ToastDemoState {
  /** 선택한 알림 유형 */
  tone: ToastToneName['name'];
  /** 선택한 표시 위치 */
  position: ToastPositionName['name'];
  /** 표시 중인 메시지 */
  message: string | undefined;
}

const TOAST_POSITION_LIST: readonly ToastPositionOption[] = [
  { value: 'top-left', label: '상단 왼쪽' },
  { value: 'top-center', label: '상단 가운데' },
  { value: 'top-right', label: '상단 오른쪽' },
  { value: 'bottom-left', label: '하단 왼쪽' },
  { value: 'bottom-center', label: '하단 가운데' },
  { value: 'bottom-right', label: '하단 오른쪽' },
];

const TOAST_PRESET_LIST: readonly ToastPreset[] = [
  { tone: 'info', label: '토스트 열기', message: demoToastMessage },
  { tone: 'success', label: '성공 토스트', message: '변경 내용을 확인했습니다.' },
  { tone: 'warning', label: '경고 토스트', message: '변경 전에 검토해 주세요.' },
  { tone: 'error', label: '오류 토스트', message: '오류 상태 미리보기입니다.' },
];

/**
 * @description 여섯 위치에 단일 알림을 띄우고 닫는 네 가지 상태의 예제
 * @returns 위치 선택과 네 가지 토스트 예제
 * @throws 없음
 */
const ToastDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [toastState, updateToastState] = useImmer<ToastDemoState>({
    tone: 'info',
    position: 'bottom-right',
    message: undefined,
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 제어 선택에서 허용된 토스트 위치 갱신
   * @param positionValue - 선택한 위치 값
   * @returns 없음
   * @throws 없음
   */
  const handleSelectPosition = (positionValue: string): void => {
    const nextPosition = TOAST_POSITION_LIST.find((positionOption) => positionOption.value === positionValue);
    if (!nextPosition) return;
    updateToastState((draft) => {
      draft.position = nextPosition.value;
    });
  };

  /**
   * @description 지금 표시할 토스트 하나를 지정한 유형으로 교체
   * @param tone - 표시할 알림 유형
   * @param message - 표시할 메시지
   * @returns 없음
   * @throws 없음
   */
  const handleShowToast = (tone: ToastToneName['name'], message: string): void => {
    updateToastState((draft) => {
      draft.tone = tone;
      draft.message = message;
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <Select
        id="doc-toast-position"
        label="토스트 표시 위치"
        options={TOAST_POSITION_LIST}
        value={toastState.position}
        onValueChange={handleSelectPosition}
      />
      <div className="flex flex-wrap gap-2">
        {TOAST_PRESET_LIST.map((preset) => (
          <Button
            key={preset.tone}
            type="button"
            tone="secondary"
            onClick={() => handleShowToast(preset.tone, preset.message)}
          >
            {preset.label}
          </Button>
        ))}
      </div>
      <Toast
        message={toastState.message}
        tone={toastState.tone}
        position={toastState.position}
        onClose={() => {
          updateToastState((draft) => {
            draft.message = undefined;
          });
        }}
      />
    </div>
  );
};

export { ToastDocs };
