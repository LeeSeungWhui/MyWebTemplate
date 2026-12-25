/**
 * 파일명: src/features/catalog/MobileTableOfContents.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 좁은 화면의 고정 목차 바와 포커스를 넘기는 목차 드로어
 */

import { Button } from '@myweb/ui/Button';
import { Drawer } from '@myweb/ui/Drawer';
import { Icon } from '@myweb/ui/Icon';
import { type JSX, type MouseEvent, useEffect } from 'react';
import { useImmer } from 'use-immer';
import { TableOfContents } from './TableOfContents.tsx';

/** 모바일 목차 상태 계약 */
interface MobileTocState {
  /** 드로어 열림 여부 */
  isOpen: boolean;
  /** 목차 내용 표시 이력 여부 */
  hasVisited: boolean;
  /** 이동 예약 섹션 식별자 */
  targetId: string;
}

/**
 * @description 모바일 목차 열기와 섹션 선택 후 포커스 이동
 * @returns 좁은 화면용 고정 목차 바
 * @throws 없음
 */
const MobileTableOfContents = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [mobileTocState, updateMobileTocState] = useImmer<MobileTocState>({
    isOpen: false,
    hasVisited: false,
    targetId: '',
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 목차 내용 최초 표시 및 네이티브 드로어 열기
   * @returns 없음
   * @throws 없음
   */
  const handleOpenToc = (): void => {
    updateMobileTocState((draft) => {
      draft.hasVisited = true;
      draft.isOpen = true;
    });
  };

  /**
   * @description 일반 닫기에서 앵커 이동 없이 목차 닫기
   * @returns 없음
   * @throws 없음
   */
  const handleCloseToc = (): void => {
    updateMobileTocState((draft) => {
      draft.isOpen = false;
    });
  };

  /**
   * @description 기본 탐색을 대기시키고 닫힌 목차에서 문서 섹션으로 이동 예약
   * @param event - 목차 링크 클릭 이벤트
   * @param id - 이동할 섹션 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleNavigateToSection = (event: MouseEvent<HTMLAnchorElement>, id: string): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    updateMobileTocState((draft) => {
      draft.targetId = id;
      draft.isOpen = false;
    });
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 드로어 포커스 복구 뒤 선택한 섹션으로 해시·포커스 전환 */
  useEffect(() => {
    if (mobileTocState.isOpen || !mobileTocState.targetId) return;
    const section = document.getElementById(mobileTocState.targetId);
    if (!section) return;
    if (window.location.hash === `#${mobileTocState.targetId}`) section.scrollIntoView();
    else window.location.hash = mobileTocState.targetId;
    section.focus({ preventScroll: true });
    updateMobileTocState((draft) => {
      draft.targetId = '';
    });
  }, [mobileTocState.isOpen, mobileTocState.targetId, updateMobileTocState]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="sticky top-0 z-30 -mx-5 border-b border-line bg-surface px-5 shadow-xs tablet:hidden">
      <div className="flex items-center justify-between gap-3 py-2">
        <span className="text-sm font-semibold tracking-normal text-content">UI 컴포넌트</span>
        <Button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={mobileTocState.isOpen}
          size="sm"
          tone="secondary"
          onClick={handleOpenToc}
        >
          <Icon name="menu" /> 목차
        </Button>
      </div>
      <Drawer title="목차" side="left" size="sm" open={mobileTocState.isOpen} onClose={handleCloseToc}>
        {mobileTocState.hasVisited && <TableOfContents onNavigate={handleNavigateToSection} />}
      </Drawer>
    </div>
  );
};

export { MobileTableOfContents };
