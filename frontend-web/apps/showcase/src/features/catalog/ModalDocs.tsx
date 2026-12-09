/**
 * 파일명: src/features/catalog/ModalDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 기본 모달과 세 크기 및 우상단 닫기 동작 비교
 */

import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const sizes = [
  { size: 'sm', label: '작은 모달 열기' },
  { size: 'md', label: '중간 모달 열기' },
  { size: 'lg', label: '큰 모달 열기' },
] as const;

type ModalSize = (typeof sizes)[number]['size'];

/** @description 기본 모달과 세 크기 및 우상단 닫기 동작 비교 */
function ModalDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    open: false,
    size: undefined as ModalSize | undefined,
  }));
  const uiObj = uiRef.current;

  /** @description 크기를 지정하거나 기본 크기로 모달 표시 */
  function openModal(size?: ModalSize): void {
    uiObj.size = size;
    uiObj.open = true;
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => openModal()}>
        모달 열기
      </Button>
      {sizes.map(({ size, label }) => (
        <Button key={size} type="button" tone="secondary" onClick={() => openModal(size)}>
          {label}
        </Button>
      ))}
      <Modal
        open={ui.open}
        title="예제 모달"
        size={ui.size}
        onClose={() => {
          uiObj.open = false;
        }}
      >
        <p className="text-muted">
          현재 크기: {ui.size ?? '기본 (md)'}. 우상단 닫기 또는 Escape로 돌아갑니다.
        </p>
      </Modal>
    </div>
  );
}

export { ModalDocs };
