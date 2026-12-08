/**
 * 파일명: src/components/Drawer.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 측면 작업 패널
 */

import { type DialogProps, DialogSurface } from './DialogSurface';

/** @description 화면 옆에서 문서 레이아웃을 움직이지 않는 작업 패널 */
function Drawer(props: DialogProps) {
  return <DialogSurface {...props} variant="drawer" />;
}

export { Drawer };
