/**
 * 파일명: src/features/auth/OfflineBanner.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-28 복귀 확인에 실패했을 때의 상단 배너
 */

import { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { explanation, type Failure } from '../../lib/failure.ts';
import { useCountdown } from '../../lib/hooks.ts';
import { Button, Notice, Palette, styles } from '../../lib/ui.tsx';

const layout = StyleSheet.create({
  banner: { padding: 14, gap: 10, borderBottomWidth: 1 },
});

/** 복귀 확인 실패 배너 계약 */
interface OfflineBannerProps {
  /** 복귀 확인의 실패. 일반 요청의 실패는 넘기지 않는다. */
  failure: Failure;
  /** 다시 확인하는 중 */
  checking: boolean;
  /** 다시 확인 */
  retry: () => void;
  /** 로그아웃 */
  logout: () => void;
}

/**
 * @description 쓰던 화면 위에서 연결 확인 실패를 알리고 다시 확인하는 배너
 * @param props - 실패와 조작
 * @returns 서버 문구 대신 고정 문구를 쓰는 배너
 * @throws 없음
 */
const OfflineBanner = ({ failure, checking, retry, logout }: OfflineBannerProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const c = useContext(Palette);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const wait = useCountdown(failure.retryAt);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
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
};

export { OfflineBanner };
