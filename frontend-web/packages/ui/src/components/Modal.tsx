/**
 * 파일명: src/components/Modal.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 중심 모달 대화상자
 */

import { type DialogProps, DialogSurface } from './DialogSurface';

/** @description 화면 중앙에서 보조 작업을 받는 모달 */
function Modal({ closeOnBackdrop = true, ...props }: DialogProps) {
  return <DialogSurface {...props} variant="modal" closeOnBackdrop={closeOnBackdrop} />;
}

export { Modal };
