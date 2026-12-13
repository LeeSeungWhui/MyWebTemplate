/**
 * 파일명: src/features/settings/ProfileSettings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 보호 프로필 및 알림 설정의 읽기·저장 경계
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import type { JSX } from 'react';
import { useState } from 'react';
import * as Api from '../../lib/api';
import type { ApiRouteContext } from '../../lib/api/client';
import { extractApiError } from '../../lib/api/extractApiError';
import {
  getMyProfileApiV1ProfileMeGetOptions,
  getMyProfileApiV1ProfileMeGetQueryKey,
  updateMyProfileApiV1ProfileMeUpdatePostMutation,
} from '../../lib/api/generated/@tanstack/react-query.gen';
import type { ProfileUpdateRequest } from '../../lib/api/generated/types.gen';
import { NotificationsForm } from './NotificationsForm';
import { ProfileForm } from './ProfileForm';

/** 프로필 설정 화면 계약 */
interface ProfileSettingsProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
  /** 알림 설정 패널 표시 여부 */
  isNotifications: boolean;
}

/**
 * @description 같은 프로필 키로 두 설정 패널을 읽고 실제 저장 결과를 공용 알림으로 전달
 * @param props - 라우터 문맥과 표시 패널
 * @returns 프로필 또는 알림 설정 패널
 * @throws 없음
 */
const ProfileSettings = ({ context, isNotifications }: ProfileSettingsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const profileQuery = Api.useGet(getMyProfileApiV1ProfileMeGetOptions);
  const updateProfile = Api.usePost(updateMyProfileApiV1ProfileMeUpdatePostMutation, {
    invalidateKeys: [getMyProfileApiV1ProfileMeGetQueryKey({ client: context.apiClient })],
    successMessage: '설정을 저장했습니다.',
    silentError: true,
    showLoading: false,
  });
  const profileResult = profileQuery.data?.result;

  /* 3. UI·폼 ====================================================================================================================== */
  const [saveErrorMessage, setSaveErrorMessage] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 확정된 프로필·알림 본문 저장과 안전한 실패 문구 보관
   * @param body - 검증된 프로필 저장 본문
   * @returns 없음
   * @throws 없음
   */
  const handleSaveProfile = async (body: ProfileUpdateRequest): Promise<void> => {
    setSaveErrorMessage('');
    try {
      await updateProfile.mutateAsync({ body });
    } catch (saveError) {
      const saveIssue = extractApiError(saveError);
      if (!saveIssue.isTransportError && !saveIssue.isCanceled) setSaveErrorMessage(saveIssue.message);
    }
  };

  /**
   * @description 실패한 프로필 조회를 다시 요청
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = (): void => {
    void profileQuery.refetch();
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <>
      {profileQuery.isPending ? (
        <p role="status" className="text-sm text-muted">
          계정 정보를 불러오는 중입니다.
        </p>
      ) : null}
      {profileQuery.isError ? (
        <div className="space-y-3">
          <Alert tone="error">계정 정보를 불러오지 못했습니다.</Alert>
          <Button type="button" tone="secondary" onClick={handleRetry}>
            다시 시도
          </Button>
        </div>
      ) : null}
      {profileResult && isNotifications ? (
        <NotificationsForm
          notifyEmail={profileResult.notifyEmail}
          notifySms={profileResult.notifySms}
          notifyPush={profileResult.notifyPush}
          onSave={handleSaveProfile}
        />
      ) : null}
      {profileResult && !isNotifications ? (
        <ProfileForm
          userLabel={profileResult.userEml ?? profileResult.userId}
          profileName={profileResult.userNm ?? ''}
          onSave={handleSaveProfile}
        />
      ) : null}
      {saveErrorMessage ? <Alert tone="error">{saveErrorMessage}</Alert> : null}
    </>
  );
};

export type { ProfileSettingsProps };
export { ProfileSettings };
