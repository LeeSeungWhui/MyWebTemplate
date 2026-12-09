/**
 * 파일명: src/features/catalog/IconDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 기호 선택에 따라 텍스트 아이콘과 접근 가능 이름을 미리 보는 예제
 */

import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const iconLabels = { check: '완료 기호', warning: '경고 기호', copy: '복사 기호' };
const iconNames = ['check', 'warning', 'copy'] as const;

/** @description 기호 선택에 따라 텍스트 아이콘과 접근 가능 이름을 미리 보는 예제 */
function IconDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ symbol: 'check' as 'check' | 'warning' | 'copy' }));
  const uiObj = uiRef.current;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="inline-flex size-11 items-center justify-center rounded-md border border-line bg-page text-heading text-accent">
        <Icon name={ui.symbol} label={iconLabels[ui.symbol]} />
      </span>
      {iconNames.map((name) => (
        <Button
          key={name}
          type="button"
          tone="secondary"
          size="sm"
          aria-pressed={ui.symbol === name}
          onClick={() => {
            uiObj.symbol = name;
          }}
        >
          <Icon name={name} /> {iconLabels[name]}
        </Button>
      ))}
    </div>
  );
}

export { IconDocs };
