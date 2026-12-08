/**
 * 파일명: src/routes/signup/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 멱등 가입과 접근 가능한 필드 검증
 */

import { useForm } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { AuthScreen } from '../../features/auth/AuthScreen';
import {
  authFailure,
  emailField,
  focusInvalidField,
  passwordField,
} from '../../features/auth/formPolicy';
import type { ApiRouteContext } from '../../lib/api/client';
import { signupApiV1AuthSignupPost } from '../../lib/api/generated/sdk.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';

/* 1. 상수 ==== */
const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, '이름을 2자 이상 입력해 주세요.')
    .max(80, '이름은 80자 이하로 입력해 주세요.'),
  email: emailField,
  password: passwordField,
});
const signupFields = [
  { name: 'name', label: '이름', type: 'text', autoComplete: 'name' },
  { name: 'email', label: '이메일', type: 'email', autoComplete: 'email' },
  { name: 'password', label: '비밀번호', type: 'password', autoComplete: 'new-password' },
] as const;
const FORM_ID = 'signup-form';

/** @description 가입 완료 전 재시도 멱등성, 입력 오류 및 결과 안내 */
function SignupView({ context }: { context: ApiRouteContext }) {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ error: '', completed: false, submissionKey: '' }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: { name: '', email: '', password: '' },
    validators: { onSubmit: signupSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 같은 초안으로 재시도할 때 기존 멱등 키를 사용 */
    onSubmit: async ({ value }) => {
      const body = signupSchema.parse(value);
      uiObj.error = '';
      if (!uiObj.submissionKey) uiObj.submissionKey = crypto.randomUUID();
      const { response } = await signupApiV1AuthSignupPost({
        client: context.apiClient,
        body,
        headers: { 'Idempotency-Key': uiObj.submissionKey },
      });
      if (response?.status === 201) {
        uiObj.completed = true;
        form.reset();
        return;
      }
      uiObj.error = authFailure(
        response?.status,
        '가입을 완료하지 못했습니다. 입력을 확인해 주세요.',
      );
    },
  });

  /* 7. 렌더링 ==== */
  return (
    <AuthScreen title="회원가입" description="업무 화면을 이용할 계정을 만드세요.">
      {ui.completed ? (
        <Alert tone="success">가입을 완료했습니다. 로그인해 주세요.</Alert>
      ) : (
        <form
          id={FORM_ID}
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          {signupFields.map(({ name, label, type, autoComplete }) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <Input
                  id={`signup-${name}`}
                  label={label}
                  type={type}
                  autoComplete={autoComplete}
                  value={field.state.value}
                  error={field.state.meta.errors[0]?.message}
                  onBlur={field.handleBlur}
                  onValueChange={(value) => {
                    uiObj.submissionKey = '';
                    field.handleChange(value);
                  }}
                />
              )}
            </form.Field>
          ))}
          {ui.error && <Alert tone="error">{ui.error}</Alert>}
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting: boolean) => (
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? '가입 중…' : '가입하기'}
              </Button>
            )}
          </form.Subscribe>
        </form>
      )}
      <Link to="/login" className="justify-self-start py-1 font-medium text-accent underline">
        로그인으로 이동
      </Link>
    </AuthScreen>
  );
}

export { SignupView };
