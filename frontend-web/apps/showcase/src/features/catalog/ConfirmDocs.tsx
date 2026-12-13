/**
 * 파일명: src/features/catalog/ConfirmDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 취소 또는 명시적 확인으로 끝나는 안내·경고·위험 확인창의 예제
 */

import { Button } from '@myweb/ui/Button';
import { Confirm } from '@myweb/ui/Confirm';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';

/** 확인 유형 계약 */
interface ConfirmToneName {
  /** 확인 유형 이름 */
  name: 'info' | 'warning' | 'danger';
}

/** 확인 프리셋 계약 */
interface ConfirmPreset {
  /** 확인 유형 */
  tone: ConfirmToneName['name'];
  /** 여는 버튼 이름 */
  label: string;
}

/** 확인 예제 상태 계약 */
interface ConfirmDemoState {
  /** 대화상자 열림 여부 */
  isOpen: boolean;
  /** 선택한 확인 유형 */
  tone: ConfirmToneName['name'];
  /** 확인 결과 문구 */
  result: string;
}

const CONFIRM_CHOICE_LIST: readonly ConfirmPreset[] = [
  { tone: 'info', label: '확인창 열기' },
  { tone: 'warning', label: '경고 확인창 열기' },
  { tone: 'danger', label: '위험 확인창 열기' },
];

/**
 * @description 취소 또는 명시적 확인으로 끝나는 안내·경고·위험 확인창의 예제
 * @returns 확인창과 결과 안내
 * @throws 없음
 */
const ConfirmDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [confirmState, updateConfirmState] = useImmer<ConfirmDemoState>({
    isOpen: false,
    tone: 'info',
    result: '',
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 선택한 확인 유형과 대화 활성 상태 기록
   * @param tone - 표시할 확인 유형
   * @returns 없음
   * @throws 없음
   */
  const handleShowConfirm = (tone: ConfirmToneName['name']): void => {
    updateConfirmState((draft) => {
      draft.tone = tone;
      draft.isOpen = true;
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {CONFIRM_CHOICE_LIST.map((choice) => (
          <Button key={choice.tone} type="button" tone="secondary" onClick={() => handleShowConfirm(choice.tone)}>
            {choice.label}
          </Button>
        ))}
      </div>
      <Confirm
        open={confirmState.isOpen}
        title="예제 확인창"
        message="계속하려면 확인을 선택하세요. 취소 또는 Escape는 동작을 실행하지 않습니다."
        tone={confirmState.tone}
        onClose={() => {
          updateConfirmState((draft) => {
            draft.isOpen = false;
          });
        }}
        onConfirm={() => {
          updateConfirmState((draft) => {
            draft.result = `${draft.tone} 동작을 확인했습니다.`;
          });
        }}
      />
      {confirmState.result && (
        <p role="status" className="text-sm text-muted">
          {confirmState.result}
        </p>
      )}
    </div>
  );
};

export { ConfirmDocs };
