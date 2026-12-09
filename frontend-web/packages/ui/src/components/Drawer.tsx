/**
 * 파일명: src/components/Drawer.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 방향과 접기 버튼을 선택하는 작업 패널
 */

import { type DialogProps, DialogSurface, type DrawerSide } from './DialogSurface';

type DrawerProps = DialogProps & { side?: DrawerSide; collapseButton?: boolean };

/** @description 문서 레이아웃을 움직이지 않는 화면 가장자리 작업 패널 */
function Drawer({ closeOnBackdrop = true, ...props }: DrawerProps) {
  return <DialogSurface {...props} variant="drawer" closeOnBackdrop={closeOnBackdrop} />;
}

export { Drawer };
