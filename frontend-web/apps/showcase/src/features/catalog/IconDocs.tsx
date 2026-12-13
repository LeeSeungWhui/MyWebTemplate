/**
 * 파일명: src/features/catalog/IconDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 기호 선택에 따라 텍스트 아이콘과 접근 가능 이름을 미리 보는 예제
 */

import { Button } from '@myweb/ui/Button';
import { Icon } from '@myweb/ui/Icon';
import { type JSX, useState } from 'react';

/** 아이콘 이름 계약 */
interface IconName {
  /** 선택 가능한 기호 이름 */
  name: 'check' | 'warning' | 'copy';
}

const ICON_NAME_LIST: readonly IconName['name'][] = ['check', 'warning', 'copy'];
const ICON_LABEL_MAP: { check: string; warning: string; copy: string } = {
  check: '완료 기호',
  warning: '경고 기호',
  copy: '복사 기호',
};

/**
 * @description 기호 선택에 따라 텍스트 아이콘과 접근 가능 이름을 미리 보는 예제
 * @returns 기호 선택 버튼과 미리보기 아이콘
 * @throws 없음
 */
const IconDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [selectedIcon, setSelectedIcon] = useState<IconName['name']>('check');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="inline-flex size-11 items-center justify-center rounded-md border border-line bg-page text-heading text-accent">
        <Icon name={selectedIcon} label={ICON_LABEL_MAP[selectedIcon]} />
      </span>
      {ICON_NAME_LIST.map((iconName) => (
        <Button
          key={iconName}
          type="button"
          aria-pressed={selectedIcon === iconName}
          size="sm"
          tone="secondary"
          onClick={() => setSelectedIcon(iconName)}
        >
          <Icon name={iconName} /> {ICON_LABEL_MAP[iconName]}
        </Button>
      ))}
    </div>
  );
};

export { IconDocs };
