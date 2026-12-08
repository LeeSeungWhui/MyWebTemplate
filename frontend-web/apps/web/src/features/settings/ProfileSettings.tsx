/**
 * 파일명: src/features/settings/ProfileSettings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 프로필 및 알림 설정의 읽기·저장 경계
 */

import { useForm } from '@tanstack/react-form';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { Switch } from '../../components/Switch';
import { Toast } from '../../components/Toast';
import type { ApiRouteContext } from '../../lib/api/client';
import {
  getMyProfileApiV1ProfileMeGetOptions,
  getMyProfileApiV1ProfileMeGetQueryKey,
  updateMyProfileApiV1ProfileMePutMutation,
} from '../../lib/api/generated/@tanstack/react-query.gen';
import type { ProfileMeResult, ProfileUpdateRequest } from '../../lib/api/generated/types.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';
import { focusInvalidField } from '../auth/formPolicy';

const PROFILE_FORM_ID = 'profile-settings-form';
const profileSchema = z.object({
  userNm: z
    .string()
    .trim()
    .min(2, '이름을 2자 이상 입력해 주세요.')
    .max(80, '이름은 80자 이하로 입력해 주세요.'),
});
const notificationSchema = z.object({
  notifyEmail: z.boolean(),
  notifySms: z.boolean(),
  notifyPush: z.boolean(),
});
const notificationFields = [
  { name: 'notifyEmail', label: '이메일 알림' },
  { name: 'notifySms', label: '문자 알림' },
  { name: 'notifyPush', label: '푸시 알림' },
] as const;

type ProfileFormProps = {
  profile: ProfileMeResult;
  onSave: (body: ProfileUpdateRequest) => Promise<void>;
};

/** @description 이름 변경용 폼과 읽기 전용 계정 식별 정보 */
function ProfileForm({ profile, onSave }: ProfileFormProps) {
  const form = useForm({
    defaultValues: { userNm: profile.userNm ?? '' },
    validators: { onSubmit: profileSchema },
    onSubmitInvalid: () => focusInvalidField(PROFILE_FORM_ID),
    onSubmit: async ({ value }) => onSave(profileSchema.parse(value)),
  });
  return (
    <form
      id={PROFILE_FORM_ID}
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.state.isSubmitting) void form.handleSubmit();
      }}
    >
      <dl className="space-y-1">
        <dt className="text-sm font-medium">계정</dt>
        <dd className="text-muted wrap-anywhere">{profile.userEml ?? profile.userId}</dd>
      </dl>
      <form.Field name="userNm">
        {(field) => (
          <Input
            id="profile-name"
            label="이름"
            autoComplete="name"
            value={field.state.value}
            error={field.state.meta.errors[0]?.message}
            onValueChange={field.handleChange}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting: boolean) => (
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '저장 중…' : '프로필 저장'}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

/** @description 세 가지 저장된 알림 선호의 독립적인 제출 단위 */
function NotificationsForm({ profile, onSave }: ProfileFormProps) {
  const { notifyEmail, notifySms, notifyPush } = profile;
  const form = useForm({
    defaultValues: { notifyEmail, notifySms, notifyPush },
    validators: { onSubmit: notificationSchema },
    onSubmit: async ({ value }) => onSave(notificationSchema.parse(value)),
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.state.isSubmitting) void form.handleSubmit();
      }}
    >
      {notificationFields.map(({ name, label }) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Switch
              id={name}
              label={label}
              checked={field.state.value}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
      ))}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting: boolean) => (
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '저장 중…' : '알림 설정 저장'}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

/** @description 같은 프로필 키로 두 설정 패널을 읽고 실제 저장 결과를 알림 */
function ProfileSettings({
  context,
  isNotifications,
}: {
  context: ApiRouteContext;
  isNotifications: boolean;
}) {
  const { apiClient: client, queryClient } = context;
  const { data } = useSuspenseQuery(getMyProfileApiV1ProfileMeGetOptions({ client }));
  const updateProfile = useMutation(updateMyProfileApiV1ProfileMePutMutation({ client }));
  const [ui, uiRef] = useEasyObjRef(() => ({ toast: undefined as string | undefined }));
  const uiObj = uiRef.current;

  /** @description 확정된 내용의 프로필 캐시 갱신 및 안전한 저장 피드백 */
  async function save(body: ProfileUpdateRequest): Promise<void> {
    try {
      await updateProfile.mutateAsync({ client, body });
      await queryClient.invalidateQueries({
        queryKey: getMyProfileApiV1ProfileMeGetQueryKey({ client }),
        exact: true,
      });
      uiObj.toast = '설정을 저장했습니다.';
    } catch {
      uiObj.toast = '설정을 저장하지 못했습니다. 다시 시도해 주세요.';
    }
  }

  return (
    <>
      {isNotifications ? (
        <NotificationsForm profile={data.result} onSave={save} />
      ) : (
        <ProfileForm profile={data.result} onSave={save} />
      )}
      <Toast
        message={ui.toast}
        onClose={() => {
          uiObj.toast = undefined;
        }}
      />
    </>
  );
}

export { ProfileSettings };
