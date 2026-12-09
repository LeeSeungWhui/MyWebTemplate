/**
 * 파일명: src/features/catalog/MobileTableOfContents.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 좁은 화면의 고정 목차 바와 포커스를 넘기는 목차 드로어
 */

import { Button } from '@myweb/ui/Button';
import { Drawer } from '@myweb/ui/Drawer';
import { Icon } from '@myweb/ui/Icon';
import { type MouseEvent, useEffect } from 'react';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { TableOfContents } from './TableOfContents';

/** @description 모바일 목차 열기와 섹션 선택 후 포커스 이동 */
function MobileTableOfContents() {
  const [ui, uiRef] = useEasyObjRef(() => ({ open: false, visited: false, target: '' }));
  const uiObj = uiRef.current;

  /** @description 목차 내용 최초 표시 및 네이티브 드로어 열기 */
  function openToc(): void {
    uiObj.visited = true;
    uiObj.open = true;
  }

  /** @description 일반 닫기에서 앵커 이동 없이 목차 닫기 */
  function closeToc(): void {
    uiObj.open = false;
  }

  /** @description 기본 탐색을 대기시키고 닫힌 목차에서 문서 섹션으로 이동 예약 */
  function navigateToSection(event: MouseEvent<HTMLAnchorElement>, id: string): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    uiObj.target = id;
    uiObj.open = false;
  }

  /** @description 드로어 포커스 복구 뒤 선택한 섹션으로 해시·포커스 전환 */
  useEffect(() => {
    if (ui.open || !ui.target) return;
    const section = document.getElementById(ui.target);
    if (!section) return;
    if (window.location.hash === `#${ui.target}`) section.scrollIntoView();
    else window.location.hash = ui.target;
    section.focus({ preventScroll: true });
    uiRef.current.target = '';
  }, [ui.open, ui.target, uiRef]);

  return (
    <div className="sticky top-0 z-30 -mx-5 border-b border-line bg-surface px-5 shadow-xs tablet:hidden">
      <div className="flex items-center justify-between gap-3 py-2">
        <span className="text-sm font-semibold tracking-normal text-content">UI 컴포넌트</span>
        <Button
          type="button"
          size="sm"
          tone="secondary"
          aria-haspopup="dialog"
          aria-expanded={ui.open}
          onClick={openToc}
        >
          <Icon name="menu" /> 목차
        </Button>
      </div>
      <Drawer title="목차" side="left" size="sm" open={ui.open} onClose={closeToc}>
        {ui.visited && <TableOfContents onNavigate={navigateToSection} />}
      </Drawer>
    </div>
  );
}

export { MobileTableOfContents };
