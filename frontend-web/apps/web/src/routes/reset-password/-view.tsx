/**
 * 파일명: src/routes/reset-password/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 일회용 비밀번호 재설정과 브라우저 방문 기록 보호
 */

import { useForm } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { AuthScreen } from '../../features/auth/AuthScreen';
import { authFailure, focusInvalidField, passwordField } from '../../features/auth/formPolicy';
import { consumeResetLink } from '../../features/auth/resetLink';
import type { ApiRouteContext } from '../../lib/api/client';
import { completePasswordResetApiV1AuthPasswordResetCompletePost2 } from '../../lib/api/generated/sdk.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';

/* 1. 상수 ==== */
const resetSchema = z.object({ newPassword: passwordField });
const FORM_ID = 'reset-password-form';
const INVALID_LINK = '재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.';

/** @description URL 자격을 메모리로만 이동하고 일회용 재설정 진행 */
function ResetPasswordView({ context }: { context: ApiRouteContext }) {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ error: '', hasToken: false, completed: false }));
  const uiObj = uiRef.current;
  const tokenRef = useRef<string | null>(undefined);
  const form = useForm({
    defaultValues: { newPassword: '' },
    validators: { onSubmit: resetSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 비밀번호 변경 후 계정의 다른 탭 캐시와 현재 자격 메모리 정리 */
    onSubmit: async ({ value }) => {
      const token = tokenRef.current;
      if (!token) return;
      const { newPassword } = resetSchema.parse(value);
      uiObj.error = '';
      const { response } = await completePasswordResetApiV1AuthPasswordResetCompletePost2({
        client: context.apiClient,
        body: { token, newPassword },
      });
      if (response?.status === 200) {
        tokenRef.current = null;
        uiObj.hasToken = false;
        uiObj.completed = true;
        form.reset();
        context.identityChanges.notify();
        return;
      }
      if (response?.status === 400) {
        tokenRef.current = null;
        uiObj.hasToken = false;
        uiObj.error = INVALID_LINK;
        return;
      }
      uiObj.error = authFailure(
        response?.status,
        '비밀번호를 변경하지 못했습니다. 입력을 확인해 주세요.',
      );
    },
  });

  /* 6. useEffect ==== */
  /** @description 브라우저에서만 링크를 읽고 fragment·query를 현재 항목에서 즉시 제거 */
  useEffect(() => {
    if (tokenRef.current !== undefined) return;
    const token = consumeResetLink(new URL(window.location.href), window.history);
    tokenRef.current = token;
    uiRef.current.hasToken = Boolean(token);
    if (!token) uiRef.current.error = '유효한 재설정 링크가 필요합니다.';
  }, [uiRef]);

  /* 7. 렌더링 ==== */
  return (
    <AuthScreen title="비밀번호 재설정" description="재설정 링크로 새 비밀번호를 설정하세요.">
      {ui.completed && (
        <Alert tone="success">비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.</Alert>
      )}
      {ui.error && <Alert tone="error">{ui.error}</Alert>}
      {ui.hasToken && (
        <form
          id={FORM_ID}
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="newPassword">
            {(field) => (
              <Input
                id="reset-password"
                label="새 비밀번호"
                type="password"
                autoComplete="new-password"
                value={field.state.value}
                error={field.state.meta.errors[0]?.message}
                onValueChange={field.handleChange}
                onBlur={field.handleBlur}
              />
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting: boolean) => (
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? '변경 중…' : '비밀번호 변경'}
              </Button>
            )}
          </form.Subscribe>
        </form>
      )}
      <div className="flex flex-wrap gap-4 text-sm text-accent">
        <Link to="/forgot-password" className="py-1 underline">
          새 링크 요청
        </Link>
        <Link to="/login" className="py-1 underline">
          로그인으로 이동
        </Link>
      </div>
    </AuthScreen>
  );
}

export { ResetPasswordView };
