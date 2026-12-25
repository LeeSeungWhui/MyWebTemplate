/**
 * 파일명: src/features/settings/SessionSettings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 모든 기기의 로그인 세션 종료와 인증 상태 정리
 */

import { Button } from '@myweb/ui/Button';
import { Confirm } from '@myweb/ui/Confirm';
import { type JSX, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import * as Api from '../../api/index.ts';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';
import { REVOKE_ALL } from '../auth/authOperations.ts';

/** 세션 관리 구획 계약 */
interface SessionSettingsProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
}

/**
 * @description 확인을 거친 전체 세션 폐기와 모든 탭의 인증 정리
 * @param props - 라우터 요청 문맥
 * @returns 모든 기기 로그아웃 버튼과 확인창·오류 안내
 * @throws 없음
 */
const SessionSettings = ({ context }: SessionSettingsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  // 이미 끝난 세션의 401은 성공과 같으므로 중앙 알람에 맡기지 않는다.
  const revokeMutation = Api.usePost(REVOKE_ALL, { inlineError: true, showLoading: false });

  /* 3. UI·폼 ====================================================================================================================== */
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState('');
  const revokeButtonRef = useRef<HTMLButtonElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 이전 오류를 지우고 확인창 열기
   * @returns 없음
   * @throws 없음
   */
  const handleOpenConfirm = (): void => {
    setRevokeError('');
    setIsConfirmOpen(true);
  };

  /**
   * @description 잠금을 풀고 오류를 표시한 뒤 잠긴 동안 사라진 초점 복구. 사용자가 옮긴 초점은 유지
   * @param errorText - describeApiError가 만든 표시 문구
   * @returns 없음
   * @throws 없음
   */
  const showRevokeError = (errorText: string): void => {
    // 잠긴 버튼은 초점을 받지 못하므로 잠금을 푼 화면을 먼저 반영한다.
    flushSync(() => {
      setRevokeError(errorText);
      setIsRevoking(false);
    });
    const focused = document.activeElement;
    if (focused === document.body || focused?.closest('dialog:not([open])')) revokeButtonRef.current?.focus();
  };

  /**
   * @description 세션 폐기가 확정되거나 이미 끝난 경우에만 로그인으로 이동하고 그 밖의 실패는 화면에 안내
   * @returns 없음
   * @throws 없음
   */
  const handleRevokeAll = async (): Promise<void> => {
    setIsRevoking(true);
    try {
      await revokeMutation.mutateAsync({});
    } catch (revokeFailure) {
      if (extractApiError(revokeFailure).httpStatus !== 401) {
        showRevokeError(describeApiError(revokeFailure));
        return;
      }
    }
    context.identityChanges.notify();
    window.location.replace('/login');
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <section aria-labelledby="session-settings" className="grid gap-4 border-t border-line pt-4">
      <h2 id="session-settings" className="text-lg font-semibold">
        세션 관리
      </h2>
      <Button
        type="button"
        tone="secondary"
        ref={revokeButtonRef}
        loading={isRevoking}
        onClick={handleOpenConfirm}
        className="justify-self-start"
      >
        모든 기기 로그아웃
      </Button>
      <ErrorAlert message={revokeError} />
      <Confirm
        open={isConfirmOpen}
        title="모든 기기 로그아웃"
        message="모든 기기에서 로그아웃할까요? 현재 기기를 포함한 모든 로그인 세션이 종료됩니다."
        tone="warning"
        confirmLabel="모두 로그아웃"
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={() => void handleRevokeAll()}
      />
    </section>
  );
};

export type { SessionSettingsProps };
export { SessionSettings };
