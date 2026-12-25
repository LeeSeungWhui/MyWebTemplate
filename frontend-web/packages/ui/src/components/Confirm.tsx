/**
 * 파일명: src/components/Confirm.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 명시적 확인과 취소 대화상자
 */

import { type JSX, useId } from 'react';
import { Button } from './Button.tsx';
import { DialogSurface } from './DialogSurface.tsx';
import { OverlayIcon, type OverlayTone } from './OverlayIcon.tsx';

/** 확인 대화상자 계약 */
interface ConfirmProps {
  /** 열림 여부 */
  open: boolean;
  /** 대화상자 제목 */
  title: string;
  /** 확인 본문 */
  message: string;
  /** 본문 강조 */
  tone?: 'info' | 'warning' | 'danger';
  /** 취소 버튼 문구 */
  cancelLabel?: string;
  /** 확인 버튼 문구 */
  confirmLabel?: string;
  /** 닫기 요청 처리 */
  onClose: () => void;
  /** 확인 처리 */
  onConfirm: () => void;
}

/**
 * @description 취소에 초기 포커스를 두는 확인 대화상자
 * @param props - 제목·본문·버튼 문구·닫기·확인 처리
 * @returns 취소와 확인 동작을 제공하는 대화상자
 * @throws 없음
 */
const Confirm = ({
  open,
  title,
  message,
  tone = 'info',
  cancelLabel = '취소',
  confirmLabel = '확인',
  onClose,
  onConfirm,
}: ConfirmProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const descriptionId = useId();
  const overlayTone: OverlayTone['tone'] = tone === 'danger' ? 'error' : tone;

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 대화상자 닫기 후 확인 콜백 실행
   * @returns 없음
   * @throws 없음
   */
  const handleConfirm = (): void => {
    onClose();
    onConfirm();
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
        <OverlayIcon tone={overlayTone} />
        <p
          id={descriptionId}
          className="min-w-0 self-center text-sm whitespace-pre-line text-muted wrap-break-word break-keep"
        >
          {message}
        </p>
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" tone="secondary" onClick={onClose} data-dialog-initial-focus="true">
          {cancelLabel}
        </Button>
        <Button type="button" tone={tone === 'danger' ? 'danger' : 'primary'} onClick={handleConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </DialogSurface>
  );
};

export type { ConfirmProps };
export { Confirm };
