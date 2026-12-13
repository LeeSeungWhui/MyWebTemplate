/**
 * 파일명: src/features/tasks/TaskEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 업무 생성·수정 폼과 모달 내 저장 상태
 */

import { Alert } from '@myweb/ui/Alert';
import { focusInvalidField, useAppForm } from '@myweb/ui/form';
import { Modal } from '@myweb/ui/Modal';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import * as Api from '../../lib/api';
import { extractApiError } from '../../lib/api/extractApiError';
import {
  createDataTemplateApiV1DashboardPostMutation,
  updateDataTemplateApiV1DashboardDataIdUpdatePostMutation,
} from '../../lib/api/generated/@tanstack/react-query.gen';
import type { DashboardItem, DashboardWriteRequest } from '../../lib/api/generated/types.gen';
import { z } from '../../lib/schema';
import { taskStatusOptionList } from './taskStatusOptionList';
import { taskStatusSchema } from './taskStatusSchema';

const TASK_EDITOR_FORM_ID = 'task-editor-form';
const taskSchema = z.object({
  title: z.string().trim().min(1, '제목을 입력해 주세요.').max(200, '제목은 200자까지 입력할 수 있습니다.'),
  description: z.string().trim(),
  status: z.string().pipe(taskStatusSchema),
  amount: z.string().trim().transform(Number).pipe(z.number('유효한 금액을 입력해 주세요.')),
});

/** 업무 편집 대화상자 계약 */
interface TaskEditorProps {
  /** 수정 대상이며 없으면 신규 생성 */
  initial?: DashboardItem;
  /** 대화상자 닫기 요청 */
  onClose: () => void;
  /** 저장 성공 뒤 상위 목록 동기화 */
  onSaved: (dataId: number, isNew: boolean) => void;
}

/** 동일 입력 재시도에 재사용할 멱등성 시도 값 */
interface IdempotencyAttempt {
  /** 직렬화한 제출 본문 */
  body: string;
  /** 생성 SDK 멱등성 키 */
  key: string;
}

/**
 * @description 폼 검증, 요청 중복 방지 및 같은 입력 재시도의 멱등성 키 유지
 * @param props - 수정 대상, 닫기 요청, 저장 완료 통지
 * @returns 입력·오류·처리 중 상태를 포함한 업무 편집 대화상자
 * @throws 없음
 */
const TaskEditor = ({ initial, onClose, onSaved }: TaskEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const createTaskMutation = Api.usePost(createDataTemplateApiV1DashboardPostMutation, {
    silentError: true,
    showLoading: false,
  });
  const updateTaskMutation = Api.usePost(updateDataTemplateApiV1DashboardDataIdUpdatePostMutation, {
    silentError: true,
    showLoading: false,
  });

  /* 3. UI·폼 ====================================================================================================================== */
  const [saveErrorMessage, setSaveErrorMessage] = useState('');
  const idempotencyAttemptRef = useRef<IdempotencyAttempt | null>(null);
  const taskForm = useAppForm({
    defaultValues: {
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      status: String(initial?.status ?? 'ready'),
      amount: initial ? String(initial.amount) : '',
    },
    validators: { onSubmit: taskSchema },
    onSubmitInvalid: () => focusInvalidField(TASK_EDITOR_FORM_ID),
    /** @description 검증된 본문을 현재 편집 ID 또는 신규 업무로 저장 */
    onSubmit: async ({ value }) => {
      setSaveErrorMessage('');
      const taskBody = taskSchema.parse(value);
      try {
        const savedId = await persistTask(taskBody);
        onSaved(savedId, !initial);
      } catch (saveError) {
        const saveIssue = extractApiError(saveError);
        if (!saveIssue.isTransportError && !saveIssue.isCanceled) setSaveErrorMessage(saveIssue.message);
      }
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 저장 중이 아닐 때만 대화상자 닫기 요청 전달
   * @returns 없음
   * @throws 없음
   */
  const handleCloseEditor = (): void => {
    if (taskForm.state.isSubmitting) return;
    onClose();
  };

  /**
   * @description 안정 ID로 수정하거나 같은 신규 입력의 멱등성 키 사용
   * @param body - 검증된 업무 저장 본문
   * @returns 저장 또는 생성된 업무 식별자
   * @throws 저장 실패 시 생성 SDK 오류 전파
   */
  const persistTask = async (body: DashboardWriteRequest): Promise<number> => {
    if (initial) {
      await updateTaskMutation.mutateAsync({ body, path: { dataId: initial.id } });
      return initial.id;
    }
    const serializedBody = JSON.stringify(body);
    const previousAttempt = idempotencyAttemptRef.current;
    const idempotencyAttempt =
      previousAttempt?.body === serializedBody ? previousAttempt : { body: serializedBody, key: crypto.randomUUID() };
    idempotencyAttemptRef.current = idempotencyAttempt;
    const createdResponse = await createTaskMutation.mutateAsync({
      body,
      headers: { 'Idempotency-Key': idempotencyAttempt.key },
    });
    return createdResponse.result.id;
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <Modal open title={initial ? '업무 수정' : '업무 추가'} closeOnBackdrop={false} onClose={handleCloseEditor}>
      <taskForm.AppForm>
        <form
          id={TASK_EDITOR_FORM_ID}
          noValidate
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            if (taskForm.state.isSubmitting) return;
            void taskForm.handleSubmit();
          }}
          className="grid gap-4"
        >
          <taskForm.AppField name="title">
            {(field) => <field.Input id="task-title" label="제목" maxLength={200} />}
          </taskForm.AppField>
          <taskForm.AppField name="description">
            {(field) => <field.Textarea id="task-description" label="설명" rows={5} />}
          </taskForm.AppField>
          <taskForm.AppField name="status">
            {(field) => <field.Select id="task-status" label="업무 상태" options={taskStatusOptionList} />}
          </taskForm.AppField>
          <taskForm.AppField name="amount">
            {(field) => <field.NumberInput id="task-amount" label="금액" step="any" />}
          </taskForm.AppField>
          {saveErrorMessage ? <Alert tone="error">{saveErrorMessage}</Alert> : null}
          <taskForm.SubmitButton label="업무 저장" pendingLabel="저장 중…" />
        </form>
      </taskForm.AppForm>
    </Modal>
  );
};

export type { TaskEditorProps };
export { TaskEditor };
