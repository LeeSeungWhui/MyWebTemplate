/**
 * 파일명: src/routes/sample/form/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 확장 폼 어댑터로 검증하는 Showcase 업무 신청 화면
 */

import { Alert } from '@myweb/ui/Alert';
import { focusInvalidField } from '@myweb/ui/form';
import { type JSX, useState } from 'react';
import { DemoPage } from '../../../components/DemoPage';
import { showcaseFixtureObj } from '../../../fixtures/overview';
import { useAppForm } from '../../../lib/form/useAppForm';
import { z } from '../../../lib/schema';

const formSchema = z.object({
  team: z.enum(showcaseFixtureObj.channelOptionList, { error: '목록에서 팀을 선택해 주세요.' }),
  priority: z.enum(['normal', 'urgent']),
  date: z.iso.date({ error: '날짜를 입력해 주세요.' }),
  time: z.iso.time({ precision: -1, error: '시간을 입력해 주세요.' }),
  isReminder: z.boolean(),
  note: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, '신청 메모를 입력해 주세요.'),
      z.maxLength(2000, '신청 메모는 2000자 이하여야 합니다.'),
    ),
});
const SAMPLE_FORM_ID = 'sample-form';

/** 신청 폼 값 계약 */
interface FormValues {
  /** 담당 팀 */
  team: string;
  /** 우선순위 */
  priority: 'normal' | 'urgent';
  /** 희망 날짜 */
  date: string;
  /** 희망 시간 */
  time: string;
  /** 리마인더 설정 여부 */
  isReminder: boolean;
  /** 신청 메모 */
  note: string;
}

const INITIAL_FORM_VALUES: FormValues = {
  team: '',
  priority: 'normal',
  date: '',
  time: '',
  isReminder: false,
  note: showcaseFixtureObj.editorSeed,
};

/**
 * @description 확장 어댑터와 Zod 검증을 사용하는 업무 신청 정적 데모 화면
 * @returns 서버 전송 없는 업무 신청 폼
 * @throws 없음
 */
const FormView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [summaryMessage, setSummaryMessage] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const form = useAppForm({
    defaultValues: INITIAL_FORM_VALUES,
    validators: { onSubmit: formSchema },
    /** @description 오류를 안내하고 첫 잘못된 필드로 포커스 */
    onSubmitInvalid: () => {
      setSummaryMessage('');
      setFeedbackError('표시된 필드를 확인해 주세요.');
      focusInvalidField(SAMPLE_FORM_ID);
    },
    /** @description Zod 검사 뒤 저장 결과를 현재 화면 메모리에만 기록 */
    onSubmit: ({ value }) => {
      const parsedValue = formSchema.parse(value);
      setFeedbackError('');
      setSummaryMessage(
        `${parsedValue.team} · ${parsedValue.date} ${parsedValue.time} · ${parsedValue.priority === 'urgent' ? '긴급' : '일반'}${parsedValue.isReminder ? ' · 리마인더' : ''}`,
      );
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage
      label="샘플 03 · 입력"
      title="업무 신청 폼"
      description="유효성 검증과 다양한 제어 입력을 시험해 보세요. 이 폼은 서버로 전송되지 않습니다."
    >
      <form.AppForm>
        <form
          id={SAMPLE_FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (form.state.isSubmitting) return;
            void form.handleSubmit();
          }}
          className="grid max-w-[65rem] gap-5"
        >
          <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[15rem_minmax(0,1fr)]">
            <h2 className="text-base font-semibold">요청 정보</h2>
            <div className="grid min-w-0 gap-4">
              <form.AppField name="team">
                {(field) => (
                  <field.Combobox
                    id="request-team"
                    label="담당 팀"
                    placeholder="팀 이름을 입력해 주세요"
                    options={showcaseFixtureObj.channelOptionList}
                  />
                )}
              </form.AppField>
              <form.AppField name="priority">
                {(field) => (
                  <field.Radiobox
                    id="request-priority"
                    label="우선순위"
                    options={showcaseFixtureObj.priorityOptionList}
                  />
                )}
              </form.AppField>
            </div>
          </section>
          <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[15rem_minmax(0,1fr)]">
            <h2 className="text-base font-semibold">희망 일정</h2>
            <div className="grid min-w-0 gap-4">
              <div className="grid gap-3 tablet:grid-cols-2">
                <form.AppField name="date">
                  {(field) => <field.DateInput id="request-date" label="희망 날짜" />}
                </form.AppField>
                <form.AppField name="time">
                  {(field) => <field.TimeInput id="request-time" label="희망 시간" />}
                </form.AppField>
              </div>
              <form.AppField name="isReminder">
                {(field) => (
                  <div>
                    <field.CheckButton id="request-reminder" label="리마인더 설정" />
                  </div>
                )}
              </form.AppField>
            </div>
          </section>
          <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[15rem_minmax(0,1fr)]">
            <h2 className="text-base font-semibold">신청 내용</h2>
            <form.AppField name="note">
              {(field) => (
                <field.EasyEditor id="request-note" label="신청 메모" initial={showcaseFixtureObj.editorSeed} />
              )}
            </form.AppField>
          </section>
          {feedbackError && <Alert tone="error">{feedbackError}</Alert>}
          <div>
            <form.SubmitButton label="데모 제출" pendingLabel="제출 중…" />
          </div>
          {summaryMessage && <Alert tone="success">데모 접수: {summaryMessage}</Alert>}
        </form>
      </form.AppForm>
    </DemoPage>
  );
};

export { FormView };
