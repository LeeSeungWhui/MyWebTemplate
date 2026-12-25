/**
 * 파일명: src/routes/forgot-password/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 계정 존재 여부를 숨기는 재설정 요청
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Link } from '@tanstack/react-router';
import { type JSX, useRef, useState } from 'react';
import { AuthScreen } from '../../features/auth/AuthScreen.tsx';
import { REQUEST_RESET } from '../../features/auth/authOperations.ts';
import { requestValidation } from '../../features/auth/requestValidation.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';

const FORGOT_FORM_ID = 'forgot-password-form';

/**
 * @description 계정이 등록되지 않아도 같은 결과를 표시하는 재설정 안내
 * @returns 검증·접수 안내를 포함한 재설정 요청 폼
 * @throws 없음
 */
const ForgotPasswordView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const forgotMutation = Api.usePost(REQUEST_RESET, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitError, setSubmitError] = useState('');
  const [isAccepted, setIsAccepted] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(FORGOT_FORM_ID);
  const requestForm = useAppForm({
    formId: FORGOT_FORM_ID,
    defaultValues: { email: '' },
    validators: { onSubmit: requestValidation },
    /** @description 첫 오류를 안내하고 확인 후 해당 필드로 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const emailIssue = firstFieldError(formApi.getFieldMeta('email')?.errors ?? []);
      if (!validate(emailIssue === undefined, emailIssue, emailRef)) return;
      focusInvalidField(FORGOT_FORM_ID);
    },
    /** @description 입력을 검증하고 접수 성공 여부만 표시 */
    onSubmit: async ({ value }) => {
      setSubmitError('');
      setIsAccepted(false);
      const requestBody = requestValidation.parse(value);
      try {
        await forgotMutation.mutateAsync({ body: requestBody });
        setIsAccepted(true);
      } catch (requestFailure) {
        const requestIssue = extractApiError(requestFailure);
        if (!requestIssue.isTransportError && !requestIssue.isCanceled) setSubmitError(requestIssue.message);
      }
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <AuthScreen
      title="비밀번호를 잊으셨나요?"
      description="가입할 때 사용한 이메일 주소를 입력해 주세요."
      links={<Link to="/login">로그인으로 이동</Link>}
    >
      <requestForm.AppForm>
        <form
          id={FORGOT_FORM_ID}
          noValidate
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            if (requestForm.state.isSubmitting) return;
            void submitAppForm(requestForm);
          }}
          className="grid gap-4"
        >
          <requestForm.AppField name="email">
            {(field) => (
              <field.Input id="forgot-email" type="email" ref={emailRef} label="이메일" autoComplete="email" />
            )}
          </requestForm.AppField>
          {submitError && <Alert tone="error">{submitError}</Alert>}
          {isAccepted && <Alert tone="success">등록된 계정이라면 재설정 안내를 받을 수 있습니다.</Alert>}
          <requestForm.SubmitButton label="재설정 요청" pendingLabel="요청 중…" />
        </form>
      </requestForm.AppForm>
      <p className="text-sm text-muted wrap-break-word break-keep">샘플 환경에서는 실제 메일을 발송하지 않습니다.</p>
    </AuthScreen>
  );
};

export { ForgotPasswordView };
