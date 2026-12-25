/**
 * 파일명: src/features/catalog/RadioButtonDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 같은 이름을 가진 개별 라디오로 알림 채널 하나를 선택하는 예제
 */

import { type JSX, useState } from 'react';
import { RadioButton } from '../../components/controls/RadioButton.tsx';

/** 알림 채널 계약 */
interface ChannelOption {
  /** 채널 값 */
  value: string;
  /** 채널 이름 */
  label: string;
}

const CHANNEL_OPTION_LIST: readonly ChannelOption[] = [
  { value: 'email', label: '이메일 알림' },
  { value: 'screen', label: '화면 알림' },
];

/**
 * @description 같은 이름을 가진 개별 라디오로 알림 채널 하나를 선택하는 예제
 * @returns 알림 방법 라디오 그룹
 * @throws 없음
 */
const RadioButtonDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [channelValue, setChannelValue] = useState('email');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-sm font-semibold">알림 방법</legend>
      {CHANNEL_OPTION_LIST.map((channel) => (
        <RadioButton
          key={channel.value}
          name="catalog-radio"
          label={channel.label}
          value={channel.value}
          checked={channelValue === channel.value}
          onChange={setChannelValue}
        />
      ))}
    </fieldset>
  );
};

export { RadioButtonDocs };
