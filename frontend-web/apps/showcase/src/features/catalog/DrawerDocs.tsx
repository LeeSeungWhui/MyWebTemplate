/**
 * 파일명: src/features/catalog/DrawerDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 기본 패널과 네 방향의 슬라이드 진입·퇴장 및 접기 버튼 예제
 */

import { Button } from '@myweb/ui/Button';
import type { DrawerSide } from '@myweb/ui/DialogSurface';
import { Drawer } from '@myweb/ui/Drawer';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';

/** 드로어 방향 선택지 계약 */
interface DrawerSideOption {
  /** 드로어 방향 */
  side: DrawerSide['side'];
  /** 여는 버튼 이름 */
  label: string;
}

/** 드로어 예제 상태 계약 */
interface DrawerDemoState {
  /** 드로어 열림 여부 */
  isOpen: boolean;
  /** 선택한 드로어 방향 */
  side: DrawerSide['side'] | undefined;
}

const DRAWER_SIDE_LIST: readonly DrawerSideOption[] = [
  { side: 'right', label: '오른쪽 드로어' },
  { side: 'left', label: '왼쪽 드로어' },
  { side: 'top', label: '위쪽 드로어' },
  { side: 'bottom', label: '아래쪽 드로어' },
];

/**
 * @description 기본 패널과 네 방향의 슬라이드 진입·퇴장 및 접기 버튼 예제
 * @returns 방향별 드로어를 여는 예제
 * @throws 없음
 */
const DrawerDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [drawerState, updateDrawerState] = useImmer<DrawerDemoState>({ isOpen: false, side: undefined });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 지정된 방향으로 드로어 표시, 미지정이면 컴포넌트 기본 방향 적용
   * @param side - 표시할 드로어 방향
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDrawer = (side?: DrawerSide['side']): void => {
    updateDrawerState((draft) => {
      draft.side = side;
      draft.isOpen = true;
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => handleOpenDrawer()}>
        드로어 열기
      </Button>
      {DRAWER_SIDE_LIST.map((sideOption) => (
        <Button key={sideOption.side} type="button" tone="secondary" onClick={() => handleOpenDrawer(sideOption.side)}>
          {sideOption.label}
        </Button>
      ))}
      <Drawer
        open={drawerState.isOpen}
        title="예제 드로어"
        side={drawerState.side}
        collapseButton={drawerState.side !== undefined}
        onClose={() => {
          updateDrawerState((draft) => {
            draft.isOpen = false;
          });
        }}
      >
        <p className="text-muted">
          {DRAWER_SIDE_LIST.find((sideOption) => sideOption.side === drawerState.side)?.label ?? '기본 오른쪽 드로어'}
          입니다. 닫기, 바깥 영역 또는 Escape로 닫을 수 있습니다.
        </p>
      </Drawer>
    </div>
  );
};

export { DrawerDocs };
