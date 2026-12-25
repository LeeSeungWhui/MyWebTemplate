/**
 * 파일명: src/features/catalog/ButtonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 기본·보조·위험 동작의 크기와 처리 중 비활성 상태 비교
 */

import { Button } from '@myweb/ui/Button';
import { type JSX, useState } from 'react';
import { CheckButton } from '../../components/CheckButton.tsx';

/**
 * @description 기본·보조·위험 동작의 크기와 처리 중 비활성 상태 비교
 * @returns 크기·톤·처리 중 상태를 시험하는 버튼 예제
 * @throws 없음
 */
const ButtonDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [isLoading, setIsLoading] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState('아직 선택하지 않았습니다.');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" tone="secondary" onClick={() => setSelectedLabel('보조 동작 선택')}>
          작은 버튼
        </Button>
        <Button type="button" loading={isLoading} onClick={() => setSelectedLabel('기본 동작 선택')}>
          기본 버튼
        </Button>
        <Button type="button" size="lg" tone="danger" onClick={() => setSelectedLabel('위험 동작 선택')}>
          큰 위험 버튼
        </Button>
      </div>
      <CheckButton label="버튼 처리 중 미리보기" checked={isLoading} onChange={setIsLoading} />
      <p role="status" className="text-sm text-muted">
        {selectedLabel}
      </p>
    </div>
  );
};

export { ButtonDocs };
