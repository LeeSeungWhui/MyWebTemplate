/**
 * 파일명: src/features/auth/Gate.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-28 회원을 확인하기 전이나 정리하는 동안의 전체 화면
 */

import { View } from 'react-native';
import { explanation, type Failure } from '../../lib/failure.ts';
import { useCountdown } from '../../lib/hooks.ts';
import { Button, Copy, Notice, Panel, styles } from '../../lib/ui.tsx';

/** 화면 전체를 쓰는 상태는 이 넷뿐이며, 이때는 회원이 없다. */
type GateState = 'restore' | 'restoring' | 'clear' | 'clearing';

/** 전체 게이트 계약 */
interface GateProps {
  /** 복원 실패, 복원 중, 삭제 실패, 로그아웃 정리 중 */
  gate: GateState;
  /** 실패 안내. 없으면 빈 문자열 */
  message: string | Failure;
  /** 시작 복원 다시 하기 */
  retry: () => void;
  /** 로그아웃 또는 저장 정보 다시 삭제 */
  logout: () => void;
}

/**
 * @description 시작 복원·로그아웃 정리·저장 정보 삭제 실패의 안내와 조작
 * @param props - 게이트 상태와 조작
 * @returns 가운데 정렬한 안내 패널
 * @throws 없음
 */
const Gate = ({ gate, message, retry, logout }: GateProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */
  const wait = useCountdown(typeof message === 'string' ? 0 : message.retryAt);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  const notice = typeof message === 'string' ? message : explanation(message, wait);
  return (
    <View style={styles.center}>
      <Panel>
        <Copy kind="heading">
          {gate === 'clearing' ? '로그아웃 중…' : gate === 'clear' ? '저장 정보 삭제 필요' : '로그인 상태 확인'}
        </Copy>
        {notice ? (
          <Notice error about={message}>
            {notice}
          </Notice>
        ) : (
          <Copy>잠시 기다려 주세요.</Copy>
        )}
        {gate === 'restore' && (
          <>
            <Button primary label="다시 확인" onPress={retry} />
            <Button label="로그아웃" onPress={logout} />
          </>
        )}
        {gate === 'clear' && <Button primary label="다시 삭제" onPress={logout} />}
      </Panel>
    </View>
  );
};

export type { GateState };
export { Gate };
