/**
 * 파일명: src/features/catalog/ButtonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 기본·보조·위험 동작의 크기와 처리 중 비활성 상태 비교
 */

import { Button } from '../../components/Button';
import { CheckButton } from '../../components/CheckButton';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 기본·보조·위험 동작의 크기와 처리 중 비활성 상태 비교 */
function ButtonDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    loading: false,
    selected: '아직 선택하지 않았습니다.',
  }));
  const uiObj = uiRef.current;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          tone="secondary"
          onClick={() => {
            uiObj.selected = '보조 동작 선택';
          }}
        >
          작은 버튼
        </Button>
        <Button
          type="button"
          loading={ui.loading}
          onClick={() => {
            uiObj.selected = '기본 동작 선택';
          }}
        >
          기본 버튼
        </Button>
        <Button
          type="button"
          size="lg"
          tone="danger"
          onClick={() => {
            uiObj.selected = '위험 동작 선택';
          }}
        >
          큰 위험 버튼
        </Button>
      </div>
      <CheckButton
        label="버튼 처리 중 미리보기"
        checked={ui.loading}
        onChange={(loading) => {
          uiObj.loading = loading;
        }}
      />
      <p role="status" className="text-sm text-muted">
        {ui.selected}
      </p>
    </div>
  );
}

export { ButtonDocs };
