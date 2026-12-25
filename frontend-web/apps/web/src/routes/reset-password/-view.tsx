/**
 * 파일명: src/routes/reset-password/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 일회용 비밀번호 재설정과 브라우저 방문 기록 보호
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Link } from '@tanstack/react-router';
import { type JSX, useEffect, useRef, useState } from 'react';
import { AuthScreen } from '../../features/auth/AuthScreen.tsx';
import { COMPLETE_RESET } from '../../features/auth/authOperations.ts';
import { consumeResetLink } from '../../features/auth/resetLink.ts';
import { resetValidation } from '../../features/auth/resetValidation.ts';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';

const RESET_FORM_ID = 'reset-password-form';
const INVALID_LINK_MESSAGE = '재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.';

/** 재설정 화면 계약 */
interface ResetPasswordViewProps {
  /** 라우터 API·세션 문맥 */
  context: ApiRouteContext;
}

/**
 * @description URL 자격을 메모리로만 이동하고 일회용 재설정 진행
 * @param props - 라우터 API 문맥
 * @returns 재설정 완료 폼과 안내
 * @throws 없음
 */
const ResetPasswordView = ({ context }: ResetPasswordViewProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const resetMutation = Api.usePost(COMPLETE_RESET, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitError, setSubmitError] = useState('');
  const [hasResetToken, setHasResetToken] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(RESET_FORM_ID);
  const resetForm = useAppForm({
    formId: RESET_FORM_ID,
    defaultValues: { token: '', newPassword: '' },
    validators: { onSubmit: resetValidation },
    /** @description 첫 오류를 안내하고 확인 후 해당 필드로 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const passwordIssue = firstFieldError(formApi.getFieldMeta('newPassword')?.errors ?? []);
      if (!validate(passwordIssue === undefined, passwordIssue, passwordRef)) return;
      focusInvalidField(RESET_FORM_ID);
    },
    /** @description 비밀번호 변경 후 계정의 다른 탭 캐시와 현재 자격 메모리 정리 */
    onSubmit: async ({ value }) => {
      const resetBody = resetValidation.parse(value);
      setSubmitError('');
      try {
        await resetMutation.mutateAsync({ body: resetBody });
        setHasResetToken(false);
        setIsCompleted(true);
        resetForm.reset();
        context.identityChanges.notify();
      } catch (resetFailure) {
        const resetIssue = extractApiError(resetFailure);
        if (resetIssue.code === 'AUTH_400_RESET_INVALID_OR_EXPIRED') {
          setHasResetToken(false);
          resetForm.reset();
          setSubmitError(INVALID_LINK_MESSAGE);
          return;
        }
        if (!resetIssue.isTransportError && !resetIssue.isCanceled) setSubmitError(resetIssue.message);
      }
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */
  /** @description 브라우저에서만 링크를 읽고 fragment·query를 현재 항목에서 즉시 제거 */
  useEffect(() => {
    let isActive = true;
    queueMicrotask(() => {
      if (!isActive) return;
      const resetToken = consumeResetLink(new URL(window.location.href), window.history);
      if (resetToken) resetForm.setFieldValue('token', resetToken);
      setHasResetToken(Boolean(resetToken));
      if (!resetToken) setSubmitError('유효한 재설정 링크가 필요합니다.');
    });
    return () => {
      isActive = false;
    };
  }, [resetForm]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <AuthScreen
      title="비밀번호 재설정"
      description="재설정 링크로 새 비밀번호를 설정하세요."
      links={
        <>
          <Link to="/forgot-password">새 링크 요청</Link>
          <Link to="/login">로그인으로 이동</Link>
        </>
      }
    >
      {isCompleted && <Alert tone="success">비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.</Alert>}
      {submitError && <Alert tone="error">{submitError}</Alert>}
      {hasResetToken && (
        <resetForm.AppForm>
          <form
            id={RESET_FORM_ID}
            noValidate
            onSubmit={(submitEvent) => {
              submitEvent.preventDefault();
              if (resetForm.state.isSubmitting) return;
              void submitAppForm(resetForm);
            }}
            className="grid gap-4"
          >
            <resetForm.AppField name="newPassword">
              {(field) => (
                <field.Input
                  id="reset-password"
                  type="password"
                  ref={passwordRef}
                  label="새 비밀번호"
                  autoComplete="new-password"
                />
              )}
            </resetForm.AppField>
            <resetForm.SubmitButton label="비밀번호 변경" pendingLabel="변경 중…" />
          </form>
        </resetForm.AppForm>
      )}
    </AuthScreen>
  );
};

export type { ResetPasswordViewProps };
export { ResetPasswordView };
