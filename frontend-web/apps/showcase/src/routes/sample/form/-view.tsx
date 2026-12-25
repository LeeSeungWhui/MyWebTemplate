/**
 * 파일명: src/routes/sample/form/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 확장 폼 어댑터로 검증하는 Showcase 업무 신청 화면
 */

import { Alert } from '@myweb/ui/Alert';
import { firstFieldError, focusInvalidField, submitAppForm, useValidation } from '@myweb/ui/form';
import { type JSX, useRef, useState } from 'react';
import { DemoPage } from '../../../components/DemoPage.tsx';
import { formValidation } from '../../../features/sample/formValidation.ts';
import { showcaseFixtureObj } from '../../../fixtures/overview.ts';
import { useAppForm } from '../../../lib/form/useAppForm.ts';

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
  const teamRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const validate = useValidation(SAMPLE_FORM_ID);
  const form = useAppForm({
    formId: SAMPLE_FORM_ID,
    defaultValues: INITIAL_FORM_VALUES,
    validators: { onSubmit: formValidation },
    /** @description 첫 오류를 안내하고 확인 후 해당 필드로 이동 */
    onSubmitInvalid: ({ formApi }) => {
      setSummaryMessage('');
      const teamIssue = firstFieldError(formApi.getFieldMeta('team')?.errors ?? []);
      if (!validate(teamIssue === undefined, teamIssue, teamRef)) return;
      const dateIssue = firstFieldError(formApi.getFieldMeta('date')?.errors ?? []);
      if (!validate(dateIssue === undefined, dateIssue, dateRef)) return;
      const timeIssue = firstFieldError(formApi.getFieldMeta('time')?.errors ?? []);
      if (!validate(timeIssue === undefined, timeIssue, timeRef)) return;
      const noteIssue = firstFieldError(formApi.getFieldMeta('note')?.errors ?? []);
      if (!validate(noteIssue === undefined, noteIssue, noteRef)) return;
      focusInvalidField(SAMPLE_FORM_ID);
    },
    /** @description Zod 검사 뒤 저장 결과를 현재 화면 메모리에만 기록 */
    onSubmit: ({ value }) => {
      const parsedValue = formValidation.parse(value);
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
            void submitAppForm(form);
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
                    ref={teamRef}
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
                  {(field) => <field.DateInput id="request-date" ref={dateRef} label="희망 날짜" />}
                </form.AppField>
                <form.AppField name="time">
                  {(field) => <field.TimeInput id="request-time" ref={timeRef} label="희망 시간" />}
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
                <field.EasyEditor
                  id="request-note"
                  ref={noteRef}
                  label="신청 메모"
                  initial={showcaseFixtureObj.editorSeed}
                />
              )}
            </form.AppField>
          </section>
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
