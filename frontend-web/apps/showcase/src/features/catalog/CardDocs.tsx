/**
 * 파일명: src/features/catalog/CardDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제목이 있는 콘텐츠 영역과 펼칠 수 있는 세부 정보 예제
 */

import { Button } from '@myweb/ui/Button';
import { Card } from '@myweb/ui/Card';
import { useId } from 'react';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 제목이 있는 콘텐츠 영역과 펼칠 수 있는 세부 정보 예제 */
function CardDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ expanded: false }));
  const uiObj = uiRef.current;
  const detailsId = useId();
  return (
    <Card
      title="작업 인수인계"
      action={
        <Button
          type="button"
          size="sm"
          tone="secondary"
          aria-expanded={ui.expanded}
          aria-controls={detailsId}
          onClick={() => {
            uiObj.expanded = !ui.expanded;
          }}
        >
          인수인계 세부 내용
        </Button>
      }
    >
      <p className="text-sm text-muted">완료된 업무와 다음 작업을 한 곳에 모아 둡니다.</p>
      <p id={detailsId} hidden={!ui.expanded} className="mt-3 text-sm text-content">
        검토 결과를 확인한 다음 작업 문서를 전달하세요.
      </p>
    </Card>
  );
}

export { CardDocs };
