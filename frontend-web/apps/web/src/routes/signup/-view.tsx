/**
 * 파일명: src/routes/signup/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 멱등 가입과 접근 가능한 필드 검증
 */

import { Alert } from '@myweb/ui/Alert';
import { focusInvalidField, useAppForm } from '@myweb/ui/form';
import { Link } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { emailField } from '../../features/auth/emailField';
import { passwordField } from '../../features/auth/passwordField';
import * as Api from '../../lib/api';
import { createSignupWebMutation } from '../../lib/api/client';
import { extractApiError } from '../../lib/api/extractApiError';
import { z } from '../../lib/schema';

const signupSchema = z.object({
  name: z.string().trim().min(2, '이름을 2자 이상 입력해 주세요.').max(80, '이름은 80자 이하로 입력해 주세요.'),
  email: emailField,
  password: passwordField,
});
const SIGNUP_FORM_ID = 'signup-form';

/**
 * @description 가입 완료 전 재시도 멱등성, 입력 오류 및 결과 안내
 * @returns 검증·멱등 가입·결과 안내를 포함한 회원가입 폼
 * @throws 없음
 */
const SignupView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const signupMutation = Api.usePost(createSignupWebMutation, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitError, setSubmitError] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [submissionKey, setSubmissionKey] = useState('');
  const signupForm = useAppForm({
    defaultValues: { name: '', email: '', password: '' },
    validators: { onSubmit: signupSchema },
    /** @description 제출 오류를 안내하고 첫 잘못된 필드로 포커스 */
    onSubmitInvalid: () => focusInvalidField(SIGNUP_FORM_ID),
    /** @description 초안이 바뀌면 이전 멱등 키를 폐기 */
    listeners: {
      onChange: () => {
        if (submissionKey) setSubmissionKey('');
      },
    },
    /** @description 같은 초안으로 재시도할 때 기존 멱등 키를 사용 */
    onSubmit: async ({ value }) => {
      const signupBody = signupSchema.parse(value);
      const activeKey = submissionKey || crypto.randomUUID();
      if (!submissionKey) setSubmissionKey(activeKey);
      setSubmitError('');
      try {
        await signupMutation.mutateAsync({
          body: signupBody,
          headers: { 'Idempotency-Key': activeKey },
        });
        setIsCompleted(true);
        setSubmissionKey('');
        signupForm.reset();
      } catch (signupFailure) {
        const signupIssue = extractApiError(signupFailure);
        if (!signupIssue.isTransportError && !signupIssue.isCanceled) setSubmitError(signupIssue.message);
      }
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <AuthScreen
      title="회원가입"
      description="업무 화면을 이용할 계정을 만드세요."
      links={<Link to="/login">로그인으로 이동</Link>}
    >
      {isCompleted ? (
        <Alert tone="success">가입을 완료했습니다. 로그인해 주세요.</Alert>
      ) : (
        <signupForm.AppForm>
          <form
            id={SIGNUP_FORM_ID}
            noValidate
            onSubmit={(submitEvent) => {
              submitEvent.preventDefault();
              if (signupForm.state.isSubmitting) return;
              void signupForm.handleSubmit();
            }}
            className="grid gap-4"
          >
            <signupForm.AppField name="name">
              {(field) => <field.Input id="signup-name" label="이름" autoComplete="name" />}
            </signupForm.AppField>
            <signupForm.AppField name="email">
              {(field) => <field.Input id="signup-email" type="email" label="이메일" autoComplete="email" />}
            </signupForm.AppField>
            <signupForm.AppField name="password">
              {(field) => (
                <field.Input id="signup-password" type="password" label="비밀번호" autoComplete="new-password" />
              )}
            </signupForm.AppField>
            {submitError && <Alert tone="error">{submitError}</Alert>}
            <signupForm.SubmitButton label="가입하기" pendingLabel="가입 중…" />
          </form>
        </signupForm.AppForm>
      )}
    </AuthScreen>
  );
};

export { SignupView };
