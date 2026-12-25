/**
 * 파일명: src/features/settings/NotificationsForm.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 알림 선호 변경 폼
 */

import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import type { JSX } from 'react';
import type * as Api from '../../lib/api/index.ts';
import { notificationSchema } from './notificationSchema.ts';

const NOTIFICATION_FORM_ID = 'notification-settings-form';

/** 알림 설정 항목 */
interface NotificationFieldItem {
  /** 저장 키 */
  name: 'emailNotifyYn' | 'smsNotifyYn' | 'pushNotifyYn';
  /** 화면 레이블 */
  label: string;
}

const NOTIFICATION_FIELD_LIST: NotificationFieldItem[] = [
  { name: 'emailNotifyYn', label: '이메일 알림' },
  { name: 'smsNotifyYn', label: '문자 알림' },
  { name: 'pushNotifyYn', label: '푸시 알림' },
];

/** 알림 폼 계약 */
interface NotificationsFormProps {
  /** 저장된 이메일 알림 여부 */
  emailNotifyYn: boolean;
  /** 저장된 문자 알림 여부 */
  smsNotifyYn: boolean;
  /** 저장된 푸시 알림 여부 */
  pushNotifyYn: boolean;
  /** 검증된 선호 저장 */
  onSave: (body: Api.ProfileEdit) => Promise<void>;
}

/**
 * @description 세 가지 저장된 알림 선호의 독립적인 제출 단위
 * @param props - 저장된 세 선호 값과 저장 처리
 * @returns 스위치·검증·제출 중 상태를 포함한 알림 폼
 * @throws 없음
 */
const NotificationsForm = ({
  emailNotifyYn,
  smsNotifyYn,
  pushNotifyYn,
  onSave,
}: NotificationsFormProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const validate = useValidation(NOTIFICATION_FORM_ID);
  const notificationForm = useAppForm({
    formId: NOTIFICATION_FORM_ID,
    defaultValues: { emailNotifyYn, smsNotifyYn, pushNotifyYn },
    validators: { onSubmit: notificationSchema },
    onSubmitInvalid: ({ formApi }) => {
      for (const field of NOTIFICATION_FIELD_LIST) {
        const selectionIssue = firstFieldError(formApi.getFieldMeta(field.name)?.errors ?? []);
        if (!validate(selectionIssue === undefined, selectionIssue)) return;
      }
      focusInvalidField(NOTIFICATION_FORM_ID);
    },
    /** @description 검증된 알림 선호만 프로필 저장 경계로 전달 */
    onSubmit: async ({ value }) => {
      const notificationBody = notificationSchema.parse(value);
      await onSave(notificationBody);
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <notificationForm.AppForm>
      <form
        id={NOTIFICATION_FORM_ID}
        noValidate
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (notificationForm.state.isSubmitting) return;
          void submitAppForm(notificationForm);
        }}
        className="grid gap-4"
      >
        {NOTIFICATION_FIELD_LIST.map((notificationFieldItem) => (
          <notificationForm.AppField key={notificationFieldItem.name} name={notificationFieldItem.name}>
            {(field) => <field.Switch id={notificationFieldItem.name} label={notificationFieldItem.label} />}
          </notificationForm.AppField>
        ))}
        <notificationForm.SubmitButton label="알림 설정 저장" pendingLabel="저장 중…" />
      </form>
    </notificationForm.AppForm>
  );
};

export type { NotificationsFormProps };
export { NotificationsForm };
