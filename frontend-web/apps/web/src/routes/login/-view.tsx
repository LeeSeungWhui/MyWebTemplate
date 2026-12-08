/**
 * 파일명: src/routes/login/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: TanStack Form과 Zod로 검증하는 Core 로그인 화면
 */

import { useForm } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Input } from '../../components/Input';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { authFailure, emailField, focusInvalidField } from '../../features/auth/formPolicy';
import { type ApiRouteContext, loginWeb } from '../../lib/api/client';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';

/* 1. 상수 ==== */
const loginSchema = z.object({
  username: emailField,
  password: z.string().min(8, '비밀번호를 8자 이상 입력해 주세요.').max(4096),
  rememberMe: z.boolean(),
});
const FORM_ID = 'login-form';

type LoginViewProps = { context: ApiRouteContext; nextPath: string };

/** @description 검증 및 서버 오류가 표시되는 로그인 문서 */
function LoginView({ context, nextPath }: LoginViewProps) {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ error: '' }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: { username: '', password: '', rememberMe: false },
    validators: { onSubmit: loginSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 상태별 안전 안내 및 신원 초기화 후 허용 경로 이동 */
    onSubmit: async ({ value }) => {
      uiObj.error = '';
      const status = await loginWeb(context.apiClient, loginSchema.parse(value));
      if (status !== 204) {
        const fallback =
          status === 401
            ? '이메일 또는 비밀번호를 확인해 주세요.'
            : '로그인하지 못했습니다. 입력을 확인해 주세요.';
        uiObj.error = authFailure(status, fallback);
        return;
      }
      context.identityChanges.notify();
      window.location.replace(nextPath);
    },
  });

  /* 7. 렌더링 ==== */
  return (
    <AuthScreen title="로그인" description="로그인하여 업무 목록을 확인하세요.">
      <form
        id={FORM_ID}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="username">
          {(field) => (
            <Input
              id="login-email"
              label="이메일"
              type="email"
              autoComplete="username"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <Input
              id="login-password"
              label="비밀번호"
              type="password"
              autoComplete="current-password"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Field name="rememberMe">
          {(field) => (
            <Checkbox
              id="login-remember"
              label="로그인 유지"
              checked={field.state.value}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
        {ui.error && <Alert tone="error">{ui.error}</Alert>}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting: boolean) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? '로그인 중…' : '로그인'}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <div className="flex flex-wrap gap-4 text-sm text-accent">
        <Link to="/signup" className="py-1 underline">
          회원가입
        </Link>
        <Link to="/forgot-password" className="py-1 underline">
          비밀번호 찾기
        </Link>
      </div>
    </AuthScreen>
  );
}

export { LoginView };
