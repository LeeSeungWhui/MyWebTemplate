/**
 * 파일명: src/routes/forgot-password/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 계정 존재 여부를 숨기는 재설정 요청
 */

import { useForm } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { authFailure, emailField, focusInvalidField } from '../../features/auth/formPolicy';
import type { ApiRouteContext } from '../../lib/api/client';
import { requestPasswordResetApiV1AuthPasswordResetRequestPost3 } from '../../lib/api/generated/sdk.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';

/* 1. 상수 ==== */
const requestSchema = z.object({ email: emailField });
const FORM_ID = 'forgot-password-form';

/** @description 계정이 등록되지 않아도 같은 결과를 표시하는 재설정 안내 */
function ForgotPasswordView({ context }: { context: ApiRouteContext }) {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ error: '', accepted: false }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: { email: '' },
    validators: { onSubmit: requestSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 입력을 검증하고 접수 성공 여부만 표시 */
    onSubmit: async ({ value }) => {
      uiObj.error = '';
      uiObj.accepted = false;
      const body = requestSchema.parse(value);
      const { response } = await requestPasswordResetApiV1AuthPasswordResetRequestPost3({
        client: context.apiClient,
        body,
      });
      if (response?.status === 200) uiObj.accepted = true;
      else
        uiObj.error = authFailure(
          response?.status,
          '요청을 접수하지 못했습니다. 이메일을 확인해 주세요.',
        );
    },
  });

  /* 7. 렌더링 ==== */
  return (
    <AuthScreen
      title="비밀번호를 잊으셨나요?"
      description="가입할 때 사용한 이메일 주소를 입력해 주세요."
    >
      <form
        id={FORM_ID}
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="email">
          {(field) => (
            <Input
              id="forgot-email"
              label="이메일"
              type="email"
              autoComplete="email"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        {ui.error && <Alert tone="error">{ui.error}</Alert>}
        {ui.accepted && (
          <Alert tone="success">등록된 계정이라면 재설정 안내를 받을 수 있습니다.</Alert>
        )}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting: boolean) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? '요청 중…' : '재설정 요청'}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <p className="text-sm text-muted wrap-break-word break-keep">
        샘플 환경에서는 실제 메일을 발송하지 않습니다.
      </p>
      <Link to="/login" className="justify-self-start py-1 font-medium text-accent underline">
        로그인으로 이동
      </Link>
    </AuthScreen>
  );
}

export { ForgotPasswordView };
