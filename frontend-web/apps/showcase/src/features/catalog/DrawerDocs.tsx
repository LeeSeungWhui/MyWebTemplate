/**
 * 파일명: src/features/catalog/DrawerDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 기본 패널과 네 방향의 슬라이드 진입·퇴장 및 접기 버튼 예제
 */

import { Button } from '../../components/Button';
import type { DrawerSide } from '../../components/DialogSurface';
import { Drawer } from '../../components/Drawer';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const sides = [
  { side: 'right', label: '오른쪽 드로어' },
  { side: 'left', label: '왼쪽 드로어' },
  { side: 'top', label: '위쪽 드로어' },
  { side: 'bottom', label: '아래쪽 드로어' },
] as const;

/** @description 기본 패널과 네 방향의 슬라이드 진입·퇴장 및 접기 버튼 예제 */
function DrawerDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    open: false,
    side: undefined as DrawerSide | undefined,
  }));
  const uiObj = uiRef.current;

  /** @description 지정된 방향으로 드로어 표시, 미지정이면 컴포넌트 기본 방향 적용 */
  function openDrawer(side?: DrawerSide): void {
    uiObj.side = side;
    uiObj.open = true;
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => openDrawer()}>
        드로어 열기
      </Button>
      {sides.map(({ side, label }) => (
        <Button key={side} type="button" tone="secondary" onClick={() => openDrawer(side)}>
          {label}
        </Button>
      ))}
      <Drawer
        open={ui.open}
        title="예제 드로어"
        side={ui.side}
        collapseButton={ui.side !== undefined}
        onClose={() => {
          uiObj.open = false;
        }}
      >
        <p className="text-muted">
          {sides.find(({ side }) => side === ui.side)?.label ?? '기본 오른쪽 드로어'}입니다. 닫기,
          바깥 영역 또는 Escape로 닫을 수 있습니다.
        </p>
      </Drawer>
    </div>
  );
}

export { DrawerDocs };
