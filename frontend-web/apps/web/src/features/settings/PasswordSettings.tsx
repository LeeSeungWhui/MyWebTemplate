/**
 * 파일명: src/features/settings/PasswordSettings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 비밀번호 변경 검증, 제한 안내 및 인증 상태 정리
 */

import { useForm } from '@tanstack/react-form';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import type { ApiRouteContext } from '../../lib/api/client';
import { changePasswordApiV1AuthPasswordChangePost } from '../../lib/api/generated/sdk.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';
import { authFailure, focusInvalidField } from '../auth/formPolicy';

const FORM_ID = 'password-change-form';
const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, '현재 비밀번호를 입력해 주세요.'),
    newPassword: z
      .string()
      .refine((value) => [...value].length >= 8, '새 비밀번호를 8자 이상 입력해 주세요.'),
    confirmation: z.string(),
  })
  .superRefine(({ currentPassword, newPassword, confirmation }, ctx) => {
    if (newPassword && newPassword === currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.',
      });
    }
    if (!confirmation || newPassword !== confirmation) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmation'],
        message: '새 비밀번호가 일치하지 않습니다.',
      });
    }
  });

/** @description 검증된 초 단위 제한 값 또는 일반 오류 안내 */
function passwordFailure(response: Response | undefined): string {
  const retryAfter = response?.headers.get('Retry-After');
  if (response?.status === 429 && retryAfter && /^\d{1,9}$/.test(retryAfter)) {
    return `요청이 너무 많습니다. ${Number(retryAfter)}초 후 다시 시도해 주세요.`;
  }
  return authFailure(response?.status, '비밀번호를 변경하지 못했습니다. 다시 시도해 주세요.');
}

/** @description 현재 비밀번호 검증 오류의 필드 피드백과 성공 후 전 탭 인증 정리 */
function PasswordSettings({ context }: { context: ApiRouteContext }) {
  const [ui, uiRef] = useEasyObjRef(() => ({ error: '', currentError: '' }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: { currentPassword: '', newPassword: '', confirmation: '' },
    validators: { onSubmit: passwordSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 비밀번호 확인 입력을 제외한 생성 SDK 제출과 로그인 복귀 */
    onSubmit: async ({ value }) => {
      uiObj.error = '';
      uiObj.currentError = '';
      const { currentPassword, newPassword } = passwordSchema.parse(value);
      const { response, data } = await changePasswordApiV1AuthPasswordChangePost({
        client: context.apiClient,
        body: { currentPassword, newPassword },
      });
      if (response?.status === 400) {
        uiObj.currentError = '현재 비밀번호가 일치하지 않습니다.';
        focusInvalidField(FORM_ID);
      } else if (data?.result.changed === true) {
        context.identityChanges.notify();
        window.location.replace('/login');
      } else {
        uiObj.error = passwordFailure(response);
      }
    },
  });

  return (
    <form
      id={FORM_ID}
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.state.isSubmitting) {
          uiObj.currentError = '';
          uiObj.error = '';
          void form.handleSubmit();
        }
      }}
    >
      <p className="text-sm text-muted wrap-break-word break-keep">
        비밀번호를 변경하면 모든 기기에서 로그아웃됩니다.
      </p>
      <form.Field name="currentPassword">
        {(field) => (
          <Input
            id="current-password"
            label="현재 비밀번호"
            type="password"
            autoComplete="current-password"
            value={field.state.value}
            error={field.state.meta.errors[0]?.message ?? (ui.currentError || undefined)}
            onValueChange={(value) => {
              uiObj.currentError = '';
              field.handleChange(value);
            }}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      <form.Field name="newPassword">
        {(field) => (
          <Input
            id="new-password"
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
      <form.Field name="confirmation">
        {(field) => (
          <Input
            id="confirm-password"
            label="새 비밀번호 확인"
            type="password"
            autoComplete="new-password"
            value={field.state.value}
            error={field.state.meta.errors[0]?.message}
            onValueChange={field.handleChange}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      {ui.error && <Alert tone="error">{ui.error}</Alert>}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting: boolean) => (
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '변경 중…' : '비밀번호 변경'}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

export { PasswordSettings };
