/**
 * 파일명: src/features/settings/ProfileForm.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 프로필 이름 변경 폼
 */

import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import type { JSX } from 'react';
import { useRef } from 'react';
import type * as Api from '../../lib/api/index.ts';
import { profileSchema } from './profileSchema.ts';

const PROFILE_FORM_ID = 'profile-settings-form';

/** 프로필 폼 계약 */
interface ProfileFormProps {
  /** 표시할 계정 식별 문구 */
  userLabel: string;
  /** 저장된 현재 이름 */
  profileName: string;
  /** 검증된 이름 저장 */
  onSave: (body: Api.ProfileEdit) => Promise<void>;
}

/**
 * @description 이름 변경용 폼과 읽기 전용 계정 식별 정보
 * @param props - 계정 문구, 현재 이름, 저장 처리
 * @returns 검증·제출 중 상태를 포함한 프로필 폼
 * @throws 없음
 */
const ProfileForm = ({ userLabel, profileName, onSave }: ProfileFormProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const nameRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(PROFILE_FORM_ID);
  const profileForm = useAppForm({
    formId: PROFILE_FORM_ID,
    defaultValues: { userNm: profileName },
    validators: { onSubmit: profileSchema },
    onSubmitInvalid: ({ formApi }) => {
      const nameIssue = firstFieldError(formApi.getFieldMeta('userNm')?.errors ?? []);
      if (!validate(nameIssue === undefined, nameIssue, nameRef)) return;
      focusInvalidField(PROFILE_FORM_ID);
    },
    /** @description 검증된 이름만 프로필 저장 경계로 전달 */
    onSubmit: async ({ value }) => {
      const profileBody = profileSchema.parse(value);
      await onSave(profileBody);
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <profileForm.AppForm>
      <form
        id={PROFILE_FORM_ID}
        noValidate
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (profileForm.state.isSubmitting) return;
          void submitAppForm(profileForm);
        }}
        className="grid gap-4"
      >
        <dl className="space-y-1">
          <dt className="text-sm font-medium">계정</dt>
          <dd className="text-muted wrap-anywhere">{userLabel}</dd>
        </dl>
        <profileForm.AppField name="userNm">
          {(field) => <field.Input id="profile-name" ref={nameRef} label="이름" autoComplete="name" />}
        </profileForm.AppField>
        <profileForm.SubmitButton label="프로필 저장" pendingLabel="저장 중…" />
      </form>
    </profileForm.AppForm>
  );
};

export type { ProfileFormProps };
export { ProfileForm };
