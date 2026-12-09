/**
 * 파일명: src/features/catalog/SkeletonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 콘텐츠가 도착하기 전과 후의 자리 표시 전환 예제
 */

import { CheckButton } from '../../components/CheckButton';
import { Skeleton } from '../../components/Skeleton';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 콘텐츠가 도착하기 전과 후의 자리 표시 전환 예제 */
function SkeletonDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ waiting: true }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <CheckButton
        label="스켈레톤 보기"
        checked={ui.waiting}
        onChange={(waiting) => {
          uiObj.waiting = waiting;
        }}
      />
      <div aria-busy={ui.waiting} className="min-h-[76px] space-y-2">
        {ui.waiting ? (
          <>
            <Skeleton />
            <div className="w-2/3">
              <Skeleton />
            </div>
          </>
        ) : (
          <p className="text-sm text-content">업무 요약 콘텐츠가 표시됩니다.</p>
        )}
      </div>
    </div>
  );
}

export { SkeletonDocs };
