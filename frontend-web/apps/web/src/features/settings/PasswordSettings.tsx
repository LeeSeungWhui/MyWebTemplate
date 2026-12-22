/**
 * 파일명: src/features/settings/PasswordSettings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 비밀번호 변경 검증, 제한 안내 및 인증 상태 정리
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { CHANGE_PASSWORD } from '../../features/auth/authOperations';
import * as Api from '../../lib/api';
import type { ApiRouteContext } from '../../lib/api/client';
import { extractApiError } from '../../lib/api/extractApiError';
import { passwordValidation } from './passwordValidation';

const PASSWORD_FORM_ID = 'password-change-form';

/** 비밀번호 변경 폼 값 계약 */
interface PasswordFormValues {
  /** 현재 비밀번호 */
  currentPassword: string;
  /** 새 비밀번호 */
  newPassword: string;
  /** 새 비밀번호 확인 */
  confirmation: string;
}

/** 비밀번호 변경 화면 계약 */
interface PasswordSettingsProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
}

/**
 * @description 현재 비밀번호 검증 오류의 필드 피드백과 성공 후 전 탭 인증 정리
 * @param props - 라우터 요청 문맥
 * @returns 검증·제한 안내·인증 정리를 포함한 비밀번호 변경 폼
 * @throws 없음
 */
const PasswordSettings = ({ context }: PasswordSettingsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const changePassword = Api.usePost(CHANGE_PASSWORD, {
    silentError: true,
    showLoading: false,
  });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitErrorMessage, setSubmitErrorMessage] = useState('');
  const [currentPasswordError, setCurrentPasswordError] = useState('');
  const currentPasswordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(PASSWORD_FORM_ID);
  const passwordForm = useAppForm({
    formId: PASSWORD_FORM_ID,
    defaultValues: { currentPassword: '', newPassword: '', confirmation: '' },
    validators: { onSubmit: passwordValidation },
    onSubmitInvalid: ({ formApi }) => {
      const currentIssue = firstFieldError(formApi.getFieldMeta('currentPassword')?.errors ?? []);
      if (!validate(currentIssue === undefined, currentIssue, currentPasswordRef)) return;
      const newPasswordIssue = firstFieldError(formApi.getFieldMeta('newPassword')?.errors ?? []);
      if (!validate(newPasswordIssue === undefined, newPasswordIssue, newPasswordRef)) return;
      const confirmationIssue = firstFieldError(formApi.getFieldMeta('confirmation')?.errors ?? []);
      if (!validate(confirmationIssue === undefined, confirmationIssue, confirmationRef)) return;
      focusInvalidField(PASSWORD_FORM_ID);
    },
    /** @description 확인 입력을 제외한 검증 값을 제출 경계로 전달 */
    onSubmit: async ({ value }) => {
      const parsedPassword = passwordValidation.parse(value);
      await submitPasswordChange(parsedPassword);
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 확인 입력을 제외한 비밀번호 변경 제출과 상태별 안내
   * @param passwordValues - 검증을 통과한 비밀번호 폼 값
   * @returns 없음
   * @throws 없음
   */
  const submitPasswordChange = async (passwordValues: PasswordFormValues): Promise<void> => {
    try {
      await changePassword.mutateAsync({
        body: {
          currentPassword: passwordValues.currentPassword,
          newPassword: passwordValues.newPassword,
        },
      });
      passwordForm.reset();
      context.identityChanges.notify();
      window.location.replace('/login');
    } catch (passwordError) {
      const passwordIssue = extractApiError(passwordError);
      if (passwordIssue.code === 'AUTH_400_CURRENT_PASSWORD_INVALID') {
        setCurrentPasswordError('현재 비밀번호가 일치하지 않습니다.');
        focusInvalidField(PASSWORD_FORM_ID);
        return;
      }
      if (passwordIssue.status === 429 && passwordIssue.retryAfter !== undefined) {
        setSubmitErrorMessage(`요청이 너무 많습니다. ${passwordIssue.retryAfter}초 후 다시 시도해 주세요.`);
        return;
      }
      if (!passwordIssue.isTransportError && !passwordIssue.isCanceled) setSubmitErrorMessage(passwordIssue.message);
    }
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <passwordForm.AppForm>
      <form
        id={PASSWORD_FORM_ID}
        noValidate
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (passwordForm.state.isSubmitting) return;
          setCurrentPasswordError('');
          setSubmitErrorMessage('');
          void submitAppForm(passwordForm);
        }}
        className="grid gap-4"
      >
        <p className="text-sm text-muted wrap-break-word break-keep">
          비밀번호를 변경하면 모든 기기에서 로그아웃됩니다.
        </p>
        <passwordForm.AppField name="currentPassword">
          {(field) => (
            <field.Input
              id="current-password"
              type="password"
              ref={currentPasswordRef}
              label="현재 비밀번호"
              autoComplete="current-password"
              serverError={currentPasswordError}
            />
          )}
        </passwordForm.AppField>
        <passwordForm.AppField name="newPassword">
          {(field) => (
            <field.Input
              id="new-password"
              type="password"
              ref={newPasswordRef}
              label="새 비밀번호"
              autoComplete="new-password"
            />
          )}
        </passwordForm.AppField>
        <passwordForm.AppField name="confirmation">
          {(field) => (
            <field.Input
              id="confirm-password"
              type="password"
              ref={confirmationRef}
              label="새 비밀번호 확인"
              autoComplete="new-password"
            />
          )}
        </passwordForm.AppField>
        {submitErrorMessage ? <Alert tone="error">{submitErrorMessage}</Alert> : null}
        <passwordForm.SubmitButton label="비밀번호 변경" pendingLabel="변경 중…" />
      </form>
    </passwordForm.AppForm>
  );
};

export type { PasswordSettingsProps };
export { PasswordSettings };
