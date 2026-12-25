/**
 * 파일명: src/routes/signup/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 멱등 가입과 접근 가능한 필드 검증
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Link } from '@tanstack/react-router';
import { type JSX, useRef, useState } from 'react';
import { AuthScreen } from '../../features/auth/AuthScreen.tsx';
import { SIGNUP } from '../../features/auth/authOperations.ts';
import { signupValidation } from '../../features/auth/signupValidation.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';

const SIGNUP_FORM_ID = 'signup-form';

/**
 * @description 가입 완료 전 재시도 멱등성, 입력 오류 및 결과 안내
 * @returns 검증·멱등 가입·결과 안내를 포함한 회원가입 폼
 * @throws 없음
 */
const SignupView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const signupMutation = Api.usePost(SIGNUP, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitError, setSubmitError] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [submissionKey, setSubmissionKey] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(SIGNUP_FORM_ID);
  const signupForm = useAppForm({
    formId: SIGNUP_FORM_ID,
    defaultValues: { userNm: '', emailTxt: '', password: '' },
    validators: { onSubmit: signupValidation },
    /** @description 첫 오류를 안내하고 확인 후 해당 필드로 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const nameIssue = firstFieldError(formApi.getFieldMeta('userNm')?.errors ?? []);
      if (!validate(nameIssue === undefined, nameIssue, nameRef)) return;
      const emailIssue = firstFieldError(formApi.getFieldMeta('emailTxt')?.errors ?? []);
      if (!validate(emailIssue === undefined, emailIssue, emailRef)) return;
      const passwordIssue = firstFieldError(formApi.getFieldMeta('password')?.errors ?? []);
      if (!validate(passwordIssue === undefined, passwordIssue, passwordRef)) return;
      focusInvalidField(SIGNUP_FORM_ID);
    },
    /** @description 초안이 바뀌면 이전 멱등 키를 폐기 */
    listeners: {
      onChange: () => {
        if (submissionKey) setSubmissionKey('');
      },
    },
    /** @description 같은 초안으로 재시도할 때 기존 멱등 키를 사용 */
    onSubmit: async ({ value }) => {
      const signupBody = signupValidation.parse(value);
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
              void submitAppForm(signupForm);
            }}
            className="grid gap-4"
          >
            <signupForm.AppField name="userNm">
              {(field) => <field.Input id="signup-name" ref={nameRef} label="이름" autoComplete="name" />}
            </signupForm.AppField>
            <signupForm.AppField name="emailTxt">
              {(field) => (
                <field.Input id="signup-email" type="email" ref={emailRef} label="이메일" autoComplete="email" />
              )}
            </signupForm.AppField>
            <signupForm.AppField name="password">
              {(field) => (
                <field.Input
                  id="signup-password"
                  type="password"
                  ref={passwordRef}
                  label="비밀번호"
                  autoComplete="new-password"
                />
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
