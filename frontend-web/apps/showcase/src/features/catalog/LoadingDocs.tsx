/**
 * 파일명: src/features/catalog/LoadingDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 로딩 표시의 노출과 해제를 직접 전환하는 예제
 */

import { CheckButton } from '../../components/CheckButton';
import { Loading } from '../../components/Loading';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 로딩 표시의 노출과 해제를 직접 전환하는 예제 */
function LoadingDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ loading: true }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <CheckButton
        label="로딩 상태 보기"
        checked={ui.loading}
        onChange={(next) => {
          uiObj.loading = next;
        }}
      />
      {ui.loading ? (
        <Loading label="목록을 불러오는 중입니다." />
      ) : (
        <p className="text-sm text-muted">로딩 표시가 꺼져 있습니다.</p>
      )}
    </div>
  );
}

export { LoadingDocs };
