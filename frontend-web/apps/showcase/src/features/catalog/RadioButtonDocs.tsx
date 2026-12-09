/**
 * 파일명: src/features/catalog/RadioButtonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 같은 이름을 가진 개별 라디오로 알림 채널 하나를 선택하는 예제
 */

import { RadioButton } from '../../components/RadioButton';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const channels = [
  { value: 'email', label: '이메일 알림' },
  { value: 'screen', label: '화면 알림' },
];

/** @description 같은 이름을 가진 개별 라디오로 알림 채널 하나를 선택하는 예제 */
function RadioButtonDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ channel: 'email' }));
  const uiObj = uiRef.current;
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-sm font-semibold">알림 방법</legend>
      {channels.map(({ value, label }) => (
        <RadioButton
          key={value}
          name="catalog-radio"
          label={label}
          value={value}
          checked={ui.channel === value}
          onChange={(next) => {
            uiObj.channel = next;
          }}
        />
      ))}
    </fieldset>
  );
}

export { RadioButtonDocs };
