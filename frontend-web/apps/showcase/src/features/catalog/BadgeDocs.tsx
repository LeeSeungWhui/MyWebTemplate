/**
 * 파일명: src/features/catalog/BadgeDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 상태 선택에 따른 중립·정보·성공·경고·오류 배지의 비교
 */

import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { type JSX, useState } from 'react';

/** 배지 유형 계약 */
interface BadgeToneName {
  /** 배지 유형 이름 */
  name: 'neutral' | 'info' | 'success' | 'warning' | 'error';
}

/** 배지 상태 계약 */
interface BadgeState {
  /** 배지 유형 */
  tone: BadgeToneName['name'];
  /** 배지 문구 */
  label: string;
}

const BADGE_STATE_LIST: readonly BadgeState[] = [
  { tone: 'neutral', label: '대기' },
  { tone: 'info', label: '안내' },
  { tone: 'success', label: '완료' },
  { tone: 'warning', label: '주의' },
  { tone: 'error', label: '오류' },
];

/**
 * @description 상태 선택에 따른 중립·정보·성공·경고·오류 배지의 비교
 * @returns 상태 버튼과 현재 배지
 * @throws 없음
 */
const BadgeDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [selectedTone, setSelectedTone] = useState<BadgeToneName['name']>('neutral');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {BADGE_STATE_LIST.map((badgeState) => (
          <Button
            key={badgeState.tone}
            type="button"
            aria-pressed={selectedTone === badgeState.tone}
            size="sm"
            tone="secondary"
            onClick={() => setSelectedTone(badgeState.tone)}
          >
            {badgeState.label} 상태
          </Button>
        ))}
      </div>
      <Badge tone={selectedTone}>
        {BADGE_STATE_LIST.find((badgeState) => badgeState.tone === selectedTone)?.label}
      </Badge>
    </div>
  );
};

export { BadgeDocs };
