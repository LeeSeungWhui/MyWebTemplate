/**
 * 파일명: src/routes/sample/form/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 신청 폼 Showcase 화면
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { useForm } from '@tanstack/react-form';
import { CheckButton } from '../../../components/CheckButton';
import { Combobox } from '../../../components/Combobox';
import { DateInput } from '../../../components/DateInput';
import { DemoPage } from '../../../components/DemoPage';
import { EasyEditor } from '../../../components/EasyEditor';
import { Radiobox } from '../../../components/Radiobox';
import { TimeInput } from '../../../components/TimeInput';
import { channelOptions, editorSeed, priorityOptions } from '../../../fixtures/overview';
import { useEasyObjRef } from '../../../lib/easy/useEasyObjRef';
import { z } from '../../../lib/schema';

const formSchema = z.object({
  team: z.enum(channelOptions, { error: '목록에서 팀을 선택해 주세요.' }),
  priority: z.enum(['normal', 'urgent']),
  date: z.iso.date({ error: '날짜를 입력해 주세요.' }),
  time: z.iso.time({ precision: -1, error: '시간을 입력해 주세요.' }),
  isReminder: z.boolean(),
  note: z
    .string()
    .trim()
    .min(1, '신청 메모를 입력해 주세요.')
    .max(2000, '신청 메모는 2000자 이하여야 합니다.'),
});
const initial = {
  team: '',
  priority: 'normal',
  date: '',
  time: '',
  isReminder: false,
  note: editorSeed,
};

/** @description 신청 폼 정적 데모 및 상호작용 화면 */
function FormView() {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ summary: '', error: '' }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: initial,
    validators: { onSubmit: formSchema },
    /** @description Zod 검사 뒤 저장 결과를 현재 화면 메모리에만 기록 */
    onSubmit: ({ value }) => {
      const parsed = formSchema.parse(value);
      uiObj.error = '';
      uiObj.summary = `${parsed.team} · ${parsed.date} ${parsed.time} · ${parsed.priority === 'urgent' ? '긴급' : '일반'}${parsed.isReminder ? ' · 리마인더' : ''}`;
    },
    /** @description 오류 요약을 안내하고 첫 잘못된 필드에 포커스 */
    onSubmitInvalid: ({ formApi }) => {
      uiObj.summary = '';
      uiObj.error = '표시된 필드를 확인해 주세요.';
      const first = Object.keys(formApi.getAllErrors().fields)[0];
      const element = first && document.getElementsByName(first)[0];
      if (element instanceof HTMLElement) element.focus();
    },
  });

  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 03 · 입력"
      title="업무 신청 폼"
      description="유효성 검증과 다양한 제어 입력을 시험해 보세요. 이 폼은 서버로 전송되지 않습니다."
    >
      <form
        noValidate
        className="grid max-w-[1040px] gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[240px_minmax(0,1fr)]">
          <h2 className="text-base font-semibold">요청 정보</h2>
          <div className="grid min-w-0 gap-4">
            <form.Field name="team">
              {(field) => (
                <Combobox
                  name={field.name}
                  label="담당 팀"
                  placeholder="팀 이름을 입력해 주세요"
                  value={field.state.value}
                  options={channelOptions}
                  onValueChange={field.handleChange}
                  error={field.state.meta.errors[0]?.message}
                />
              )}
            </form.Field>
            <form.Field name="priority">
              {(field) => (
                <Radiobox
                  label="우선순위"
                  name={field.name}
                  value={field.state.value}
                  options={priorityOptions}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          </div>
        </section>
        <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[240px_minmax(0,1fr)]">
          <h2 className="text-base font-semibold">희망 일정</h2>
          <div className="grid min-w-0 gap-4">
            <div className="grid gap-3 tablet:grid-cols-2">
              <form.Field name="date">
                {(field) => (
                  <DateInput
                    id="request-date"
                    name={field.name}
                    label="희망 날짜"
                    value={field.state.value}
                    onValueChange={field.handleChange}
                    error={field.state.meta.errors[0]?.message}
                  />
                )}
              </form.Field>
              <form.Field name="time">
                {(field) => (
                  <TimeInput
                    id="request-time"
                    name={field.name}
                    label="희망 시간"
                    value={field.state.value}
                    onValueChange={field.handleChange}
                    error={field.state.meta.errors[0]?.message}
                  />
                )}
              </form.Field>
            </div>
            <form.Field name="isReminder">
              {(field) => (
                <div>
                  <CheckButton
                    label="리마인더 설정"
                    checked={field.state.value}
                    onChange={field.handleChange}
                  />
                </div>
              )}
            </form.Field>
          </div>
        </section>
        <section className="grid gap-3 border-b border-line pb-5 desktop:grid-cols-[240px_minmax(0,1fr)]">
          <h2 className="text-base font-semibold">신청 내용</h2>
          <form.Field name="note">
            {(field) => (
              <EasyEditor
                label="신청 메모"
                name={field.name}
                error={field.state.meta.errors[0]?.message}
                initial={editorSeed}
                value={field.state.value}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </section>
        {ui.error && <Alert tone="error">{ui.error}</Alert>}
        <div>
          <Button type="submit">데모 제출</Button>
        </div>
        {ui.summary && <Alert tone="success">데모 접수: {ui.summary}</Alert>}
      </form>
    </DemoPage>
  );
}

export { FormView };
