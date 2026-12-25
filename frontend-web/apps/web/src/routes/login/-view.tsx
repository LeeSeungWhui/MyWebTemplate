/**
 * 파일명: src/routes/login/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 공용 폼 어댑터와 Zod로 검증하는 Core 로그인 화면
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Link } from '@tanstack/react-router';
import { type JSX, useRef, useState } from 'react';
import { AuthScreen } from '../../features/auth/AuthScreen.tsx';
import { LOGIN } from '../../features/auth/authOperations.ts';
import { loginValidation } from '../../features/auth/loginValidation.ts';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';

const LOGIN_FORM_ID = 'login-form';

/** 로그인 화면 계약 */
interface LoginViewProps {
  /** 라우터가 제공하는 API·세션 문맥 */
  context: ApiRouteContext;
  /** 로그인 성공 뒤 이동할 내부 경로 */
  nextPath: string;
}

/**
 * @description 자격 증명과 세션 통지를 연결하는 Core 로그인 화면
 * @param props - 라우터 API 문맥과 복귀 경로
 * @returns 검증·서버 안내·이동을 포함한 로그인 폼
 * @throws 없음
 */
const LoginView = ({ context, nextPath }: LoginViewProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const loginMutation = Api.usePost(LOGIN, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [submitError, setSubmitError] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(LOGIN_FORM_ID);
  const loginForm = useAppForm({
    formId: LOGIN_FORM_ID,
    defaultValues: { username: '', password: '', rememberMe: false },
    validators: { onSubmit: loginValidation },
    /** @description 첫 오류를 안내하고 확인 후 해당 필드로 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const emailIssue = firstFieldError(formApi.getFieldMeta('username')?.errors ?? []);
      if (!validate(emailIssue === undefined, emailIssue, emailRef)) return;
      const passwordIssue = firstFieldError(formApi.getFieldMeta('password')?.errors ?? []);
      if (!validate(passwordIssue === undefined, passwordIssue, passwordRef)) return;
      focusInvalidField(LOGIN_FORM_ID);
    },
    /** @description 204 성공만 세션 변경으로 인정하고 허용 경로로 이동 */
    onSubmit: async ({ value }) => {
      setSubmitError('');
      const credentials = loginValidation.parse(value);
      try {
        await loginMutation.mutateAsync({ body: credentials });
        loginForm.reset();
        context.identityChanges.notify();
        window.location.replace(nextPath);
      } catch (loginFailure) {
        const loginIssue = extractApiError(loginFailure);
        if (!loginIssue.isTransportError && !loginIssue.isCanceled) setSubmitError(loginIssue.message);
      }
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <AuthScreen
      title="로그인"
      description="로그인하여 업무 목록을 확인하세요."
      links={
        <>
          <Link to="/signup">회원가입</Link>
          <Link to="/forgot-password">비밀번호 찾기</Link>
        </>
      }
    >
      <loginForm.AppForm>
        <form
          id={LOGIN_FORM_ID}
          noValidate
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            if (loginForm.state.isSubmitting) return;
            void submitAppForm(loginForm);
          }}
          className="grid gap-4"
        >
          <loginForm.AppField name="username">
            {(field) => (
              <field.Input id="login-email" type="email" ref={emailRef} label="이메일" autoComplete="username" />
            )}
          </loginForm.AppField>
          <loginForm.AppField name="password">
            {(field) => (
              <field.Input
                id="login-password"
                type="password"
                ref={passwordRef}
                label="비밀번호"
                autoComplete="current-password"
              />
            )}
          </loginForm.AppField>
          <loginForm.AppField name="rememberMe">
            {(field) => <field.Checkbox id="login-remember" label="로그인 유지" />}
          </loginForm.AppField>
          {submitError && <Alert tone="error">{submitError}</Alert>}
          <loginForm.SubmitButton label="로그인" pendingLabel="로그인 중…" />
        </form>
      </loginForm.AppForm>
    </AuthScreen>
  );
};

export type { LoginViewProps };
export { LoginView };
