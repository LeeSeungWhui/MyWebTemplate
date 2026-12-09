/**
 * 파일명: src/features/tasks/TaskEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 업무 생성·수정 폼과 모달 내 조회 및 저장 상태
 */

import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { Modal } from '../../components/Modal';
import { NumberInput } from '../../components/NumberInput';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { Textarea } from '../../components/Textarea';
import {
  createDataTemplateApiV1DashboardPostMutation,
  getDataTemplateDetailApiV1DashboardDataIdGetOptions,
  updateDataTemplateApiV1DashboardDataIdPutMutation,
} from '../../lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../lib/api/generated/client';
import type { DashboardItem, DashboardWriteRequest } from '../../lib/api/generated/types.gen';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { z } from '../../lib/schema';
import { focusInvalidField } from '../auth/formPolicy';
import { taskStatusOptions, taskStatusSchema } from './taskStatus';

const FORM_ID = 'task-editor-form';
const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, '제목을 입력해 주세요.')
    .max(200, '제목은 200자까지 입력할 수 있습니다.'),
  description: z.string().trim(),
  status: z.string().pipe(taskStatusSchema),
  amount: z.string().trim().transform(Number).pipe(z.number('유효한 금액을 입력해 주세요.')),
});

type TaskEditorProps = {
  client: Client;
  onClose: () => void;
  onSaved: (dataId: number, isNew: boolean) => void;
};

type TaskFormProps = TaskEditorProps & { initial?: DashboardItem };

/** @description 폼 검증, 요청 중복 방지 및 같은 입력 재시도의 멱등성 키 유지 */
function TaskEditor({ client, initial, onClose, onSaved }: TaskFormProps) {
  const createMutation = useMutation(createDataTemplateApiV1DashboardPostMutation({ client }));
  const updateMutation = useMutation(updateDataTemplateApiV1DashboardDataIdPutMutation({ client }));
  const attemptRef = useRef<{ body: string; key: string }>(null);
  const [ui, uiRef] = useEasyObjRef(() => ({ error: false }));
  const uiObj = uiRef.current;
  const form = useForm({
    defaultValues: {
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      status: String(initial?.status ?? 'ready'),
      amount: initial ? String(initial.amount) : '',
    },
    validators: { onSubmit: taskSchema },
    onSubmitInvalid: () => focusInvalidField(FORM_ID),
    /** @description 현재 편집 ID의 저장 또는 이전 요청과 동일한 신규 업무 저장 */
    onSubmit: async ({ value }) => {
      uiObj.error = false;
      const body = taskSchema.parse(value);
      try {
        const dataId = await persistTask(body);
        onSaved(dataId, !initial);
      } catch {
        uiObj.error = true;
      }
    },
  });

  /** @description 안정 ID로 업데이트하거나 같은 신규 입력의 멱등성 키 사용 */
  async function persistTask(body: DashboardWriteRequest): Promise<number> {
    if (initial) {
      await updateMutation.mutateAsync({ client, body, path: { dataId: initial.id } });
      return initial.id;
    }
    const serialized = JSON.stringify(body);
    if (attemptRef.current?.body !== serialized) {
      attemptRef.current = { body: serialized, key: crypto.randomUUID() };
    }
    const created = await createMutation.mutateAsync({
      client,
      body,
      headers: { 'Idempotency-Key': attemptRef.current.key },
    });
    return created.result.id;
  }

  return (
    <Modal
      open
      title={initial ? '업무 수정' : '업무 추가'}
      closeOnBackdrop={false}
      onClose={() => {
        if (!form.state.isSubmitting) onClose();
      }}
    >
      <form
        id={FORM_ID}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.state.isSubmitting) void form.handleSubmit();
        }}
      >
        <form.Field name="title">
          {(field) => (
            <Input
              id="task-title"
              label="제목"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Field name="description">
          {(field) => (
            <Textarea
              id="task-description"
              label="설명"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Field name="status">
          {(field) => (
            <Select
              id="task-status"
              label="업무 상태"
              options={taskStatusOptions}
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Field name="amount">
          {(field) => (
            <NumberInput
              id="task-amount"
              label="금액"
              step="any"
              value={field.state.value}
              error={field.state.meta.errors[0]?.message}
              onValueChange={field.handleChange}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        {ui.error && <Alert tone="error">업무를 저장하지 못했습니다. 다시 시도해 주세요.</Alert>}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting: boolean) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? '저장 중…' : '업무 저장'}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </Modal>
  );
}

/** @description 편집 대상 재조회 후 초기화하거나 로딩·실패 복구 모달 제공 */
function TaskUpdateEditor({ dataId, ...props }: TaskEditorProps & { dataId: number }) {
  const details = useQuery(
    getDataTemplateDetailApiV1DashboardDataIdGetOptions({ client: props.client, path: { dataId } }),
  );
  if (details.isSuccess) return <TaskEditor {...props} initial={details.data.result} />;
  return (
    <Modal open title="업무 수정" closeOnBackdrop={false} onClose={props.onClose}>
      {details.isPending ? (
        <Skeleton />
      ) : (
        <div className="space-y-3">
          <Alert tone="error">편집할 업무를 불러오지 못했습니다.</Alert>
          <Button type="button" tone="secondary" onClick={() => void details.refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}
    </Modal>
  );
}

export { TaskEditor, TaskUpdateEditor };
