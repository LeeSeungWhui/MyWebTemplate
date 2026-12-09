/**
 * 파일명: src/features/catalog/StatDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 요약 기간에 따라 숫자와 보조 설명을 바꾸는 통계 예제
 */

import { CheckButton } from '../../components/CheckButton';
import { Stat } from '../../components/Stat';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 요약 기간에 따라 숫자와 보조 설명을 바꾸는 통계 예제 */
function StatDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ monthly: false }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <CheckButton
        label="월간 집계 보기"
        checked={ui.monthly}
        onChange={(monthly) => {
          uiObj.monthly = monthly;
        }}
      />
      <Stat
        label="완료 업무"
        value={ui.monthly ? 46 : 12}
        hint={ui.monthly ? '이번 달 예시 합계' : '이번 주 예시 합계'}
      />
    </div>
  );
}

export { StatDocs };
