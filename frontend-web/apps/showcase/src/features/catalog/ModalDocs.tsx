/**
 * 파일명: src/features/catalog/ModalDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 기본 모달과 세 크기 및 우상단 닫기 동작 비교
 */

import { Button } from '@myweb/ui/Button';
import { Modal } from '@myweb/ui/Modal';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';

/** 모달 크기 계약 */
interface ModalSizeName {
  /** 모달 크기 이름 */
  name: 'sm' | 'md' | 'lg';
}

/** 모달 크기 선택지 계약 */
interface ModalSizeOption {
  /** 모달 크기 */
  size: ModalSizeName['name'];
  /** 여는 버튼 이름 */
  label: string;
}

/** 모달 예제 상태 계약 */
interface ModalDemoState {
  /** 모달 열림 여부 */
  isOpen: boolean;
  /** 선택한 모달 크기 */
  size: ModalSizeName['name'] | undefined;
}

const MODAL_SIZE_LIST: readonly ModalSizeOption[] = [
  { size: 'sm', label: '작은 모달 열기' },
  { size: 'md', label: '중간 모달 열기' },
  { size: 'lg', label: '큰 모달 열기' },
];

/**
 * @description 기본 모달과 세 크기 및 우상단 닫기 동작 비교
 * @returns 크기별 모달을 여는 예제
 * @throws 없음
 */
const ModalDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [modalState, updateModalState] = useImmer<ModalDemoState>({ isOpen: false, size: undefined });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 크기를 지정하거나 기본 크기로 모달 표시
   * @param size - 표시할 모달 크기
   * @returns 없음
   * @throws 없음
   */
  const handleOpenModal = (size?: ModalSizeName['name']): void => {
    updateModalState((draft) => {
      draft.size = size;
      draft.isOpen = true;
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => handleOpenModal()}>
        모달 열기
      </Button>
      {MODAL_SIZE_LIST.map((sizeOption) => (
        <Button key={sizeOption.size} type="button" tone="secondary" onClick={() => handleOpenModal(sizeOption.size)}>
          {sizeOption.label}
        </Button>
      ))}
      <Modal
        open={modalState.isOpen}
        title="예제 모달"
        size={modalState.size}
        onClose={() => {
          updateModalState((draft) => {
            draft.isOpen = false;
          });
        }}
      >
        <p className="text-muted">현재 크기: {modalState.size ?? '기본 (md)'}. 우상단 닫기 또는 Escape로 돌아갑니다.</p>
      </Modal>
    </div>
  );
};

export { ModalDocs };
