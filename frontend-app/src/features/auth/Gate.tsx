import { View } from 'react-native';
import { explanation, type Failure } from '../../lib/failure.ts';
import { useCountdown } from '../../lib/hooks.ts';
import { Button, Copy, Notice, Panel, styles } from '../../lib/ui.tsx';

// Only these states replace the whole screen, and none of them has a member.
export type GateState = 'restore' | 'restoring' | 'clear' | 'clearing';
interface GateProps {
  gate: GateState;
  message: string | Failure;
  retry: () => void;
  logout: () => void;
}
export function Gate({ gate, message, retry, logout }: GateProps) {
  const wait = useCountdown(typeof message === 'string' ? 0 : message.retryAt);
  const notice = typeof message === 'string' ? message : explanation(message, wait);
  return (
    <View style={styles.center}>
      <Panel>
        <Copy kind="heading">
          {gate === 'clearing'
            ? '로그아웃 중…'
            : gate === 'clear'
              ? '저장 정보 삭제 필요'
              : '로그인 상태 확인'}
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
}
