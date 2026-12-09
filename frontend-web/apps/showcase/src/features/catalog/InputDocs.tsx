/**
 * 파일명: src/features/catalog/InputDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 한 줄 제어 입력에서 문구 길이와 검증 오류를 즉시 확인하는 예제
 */

import { Input } from '../../components/Input';
import { bind } from '../../lib/easy/bind';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 한 줄 제어 입력에서 문구 길이와 검증 오류를 즉시 확인하는 예제 */
function InputDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ name: '' }));
  const error = ui.name.length === 1 ? '두 글자 이상 입력해 주세요.' : undefined;
  return (
    <div className="space-y-2">
      <Input
        id="doc-name"
        label="표시 이름"
        maxLength={24}
        error={error}
        {...bind(ui, () => uiRef, 'name')}
      />
      <p className="text-sm text-muted">입력 {ui.name.length} / 24자</p>
    </div>
  );
}

export { InputDocs };
