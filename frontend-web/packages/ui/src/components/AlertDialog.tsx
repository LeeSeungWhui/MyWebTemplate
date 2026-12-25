/**
 * 파일명: src/components/AlertDialog.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 명시적 확인을 받는 모달형 알림
 */

import { type JSX, useId } from 'react';
import { Button } from './Button.tsx';
import { DialogSurface } from './DialogSurface.tsx';
import { OverlayIcon, type OverlayTone } from './OverlayIcon.tsx';

/** 알림 대화상자 계약 */
interface AlertDialogProps {
  /** 열림 여부 */
  open: boolean;
  /** 대화상자 제목 */
  title?: string;
  /** 알림 본문 */
  message: string;
  /** 본문 강조 */
  tone?: OverlayTone['tone'];
  /** 확인 버튼 문구 */
  confirmLabel?: string;
  /** 닫기 요청 처리 */
  onClose: () => void;
  /** 확인 처리 */
  onConfirm?: () => void;
}

/**
 * @description 알림 본문과 단일 확인 동작을 제공하는 대화상자
 * @param props - 제목·본문·버튼 문구·닫기·확인 처리
 * @returns 단일 확인 동작을 제공하는 알림 대화상자
 * @throws 없음
 */
const AlertDialog = ({
  open,
  title = '알림',
  message,
  tone = 'info',
  confirmLabel = '확인',
  onClose,
  onConfirm,
}: AlertDialogProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const descriptionId = useId();

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 알림 닫기 후 선택적 확인 콜백 실행
   * @returns 없음
   * @throws 없음
   */
  const handleAcknowledge = (): void => {
    onClose();
    onConfirm?.();
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DialogSurface
      role="alertdialog"
      open={open}
      title={title}
      onClose={onClose}
      variant="modal"
      describedBy={descriptionId}
      showCloseButton={false}
      closeOnBackdrop={false}
    >
      <div className="flex items-start gap-3">
        <OverlayIcon tone={tone} />
        <p
          id={descriptionId}
          className="min-w-0 self-center text-sm whitespace-pre-line text-muted wrap-break-word break-keep"
        >
          {message}
        </p>
      </div>
      <div className="mt-6 flex justify-end border-t border-line pt-4">
        <Button type="button" onClick={handleAcknowledge} data-dialog-initial-focus="true">
          {confirmLabel}
        </Button>
      </div>
    </DialogSurface>
  );
};

export type { AlertDialogProps };
export { AlertDialog };
