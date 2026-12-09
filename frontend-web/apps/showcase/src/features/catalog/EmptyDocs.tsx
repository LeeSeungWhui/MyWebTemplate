/**
 * 파일명: src/features/catalog/EmptyDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 데이터가 없을 때 안내와 복구 동작을 제공하는 예제
 */

import { Button } from '../../components/Button';
import { Empty } from '../../components/Empty';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 데이터가 없을 때 안내와 복구 동작을 제공하는 예제 */
function EmptyDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ restricted: true }));
  const uiObj = uiRef.current;
  if (!ui.restricted) {
    return (
      <div className="space-y-2">
        <p role="status" className="text-sm text-success">
          조건을 초기화해 예제 업무 1건을 표시했습니다.
        </p>
        <Button
          type="button"
          tone="secondary"
          onClick={() => {
            uiObj.restricted = true;
          }}
        >
          조건 다시 적용
        </Button>
      </div>
    );
  }
  return (
    <Empty
      title="현재 필터의 결과 없음"
      description="필터를 초기화하면 예제 업무가 다시 표시됩니다."
    >
      <Button
        type="button"
        onClick={() => {
          uiObj.restricted = false;
        }}
      >
        필터 초기화
      </Button>
    </Empty>
  );
}

export { EmptyDocs };
