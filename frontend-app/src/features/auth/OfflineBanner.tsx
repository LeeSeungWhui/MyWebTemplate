import { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { explanation, type Failure } from '../../lib/failure.ts';
import { useCountdown } from '../../lib/hooks.ts';
import { Button, Notice, Palette, styles } from '../../lib/ui.tsx';

const layout = StyleSheet.create({
  banner: { padding: 14, gap: 10, borderBottomWidth: 1 },
});
interface OfflineBannerProps {
  failure: Failure;
  checking: boolean;
  retry: () => void;
  logout: () => void;
}
export function OfflineBanner({ failure, checking, retry, logout }: OfflineBannerProps) {
  const c = useContext(Palette);
  const wait = useCountdown(failure.retryAt);
  return (
    <View style={[layout.banner, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Notice error about={failure}>
        {explanation(
          {
            message: '연결을 확인하지 못했습니다. 저장·삭제는 연결 후 다시 시도하세요.',
            code: failure.code,
            requestId: failure.requestId,
          },
          wait,
        )}
      </Notice>
      <View style={styles.row}>
        <Button compact label="다시 확인" disabled={checking || wait > 0} onPress={retry} />
        <Button compact label="로그아웃" onPress={logout} />
      </View>
    </View>
  );
}
