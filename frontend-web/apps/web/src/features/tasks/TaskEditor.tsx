/**
 * 파일명: src/features/tasks/TaskEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 생성·수정 폼과 모달 내 저장 상태
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { focusInvalidField, getFieldError, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Modal } from '@myweb/ui/Modal';
import { useQueryClient } from '@tanstack/react-query';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { CREATE_TASK, GET_TASK, UPDATE_TASK } from '../../features/tasks/taskOperations.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import type { Task } from './readTask.ts';
import { taskStatusOptionList } from './taskStatusOptionList.ts';
import type { TaskInput } from './taskValidation.ts';
import { taskValidation } from './taskValidation.ts';

const TASK_EDITOR_FORM_ID = 'task-editor-form';

/** 업무 편집 대화상자 계약 */
interface TaskEditorProps {
  /** 수정 대상이며 없으면 신규 생성 */
  initial?: Task;
  /** 대화상자 닫기 요청 */
  onClose: () => void;
  /** 접근할 수 없는 대상이 삭제된 경우 목록 갱신 */
  onMissing?: (taskId: number, message: string) => void;
  /** 저장 성공 뒤 상위 목록 동기화 */
  onSaved: (taskId: number, isNew: boolean) => void;
}

/** 동일 입력 재시도에 재사용할 멱등성 시도 값 */
interface IdempotencyAttempt {
  /** 직렬화한 제출 본문 */
  body: string;
  /** 업무 요청 멱등성 키 */
  key: string;
}

/**
 * @description 폼 검증, 요청 중복 방지 및 같은 입력 재시도의 멱등성 키 유지
 * @param props - 수정 대상, 닫기 요청, 저장 완료 통지
 * @returns 입력·오류·처리 중 상태를 포함한 업무 편집 대화상자
 * @throws 없음
 */
const TaskEditor = ({ initial, onClose, onMissing, onSaved }: TaskEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const queryClient = useQueryClient();
  const createTaskMutation = Api.usePost(CREATE_TASK, {
    silentError: true,
    showLoading: false,
  });
  const updateTaskMutation = Api.usePost(UPDATE_TASK, {
    silentError: true,
    showLoading: false,
  });

  /* 3. UI·폼 ====================================================================================================================== */
  const [saveErrorMessage, setSaveErrorMessage] = useState('');
  const idempotencyAttemptRef = useRef<IdempotencyAttempt | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(TASK_EDITOR_FORM_ID);
  const taskForm = useAppForm({
    formId: TASK_EDITOR_FORM_ID,
    defaultValues: {
      taskNm: initial?.taskNm ?? '',
      taskDesc: initial?.taskDesc ?? '',
      taskSt: String(initial?.taskSt ?? 'ready'),
      taskAmt: initial ? String(initial.taskAmt) : '',
    },
    validators: { onSubmit: taskValidation },
    onSubmitInvalid: ({ formApi }) => {
      const titleIssue = getFieldError(formApi, 'taskNm');
      if (!validate(titleIssue === undefined, titleIssue, titleRef)) return;
      const statusIssue = getFieldError(formApi, 'taskSt');
      if (!validate(statusIssue === undefined, statusIssue, statusRef)) return;
      const amountIssue = getFieldError(formApi, 'taskAmt');
      if (!validate(amountIssue === undefined, amountIssue, amountRef)) return;
      focusInvalidField(TASK_EDITOR_FORM_ID);
    },
    /** @description 검증된 본문을 현재 편집 ID 또는 신규 업무로 저장 */
    onSubmit: async ({ value }) => {
      setSaveErrorMessage('');
      const taskBody = taskValidation.parse(value);
      try {
        const taskId = await persistTask(taskBody);
        onSaved(taskId, !initial);
      } catch (saveError) {
        const saveIssue = extractApiError(saveError);
        if (initial && onMissing && saveIssue.code === 'TASK_404_NOT_FOUND') {
          onMissing(initial.taskId, saveIssue.message);
          return;
        }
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
   * @throws 저장 실패 시 업무 요청 오류 전파
   */
  const persistTask = async (body: TaskInput): Promise<number> => {
    if (initial) {
      const savedTask = await updateTaskMutation.mutateAsync({ body, path: { taskId: initial.taskId } });
      const detailKey = queryKey(GET_TASK, { path: { taskId: initial.taskId } });
      // 저장 전에 시작한 상세 조회가 늦게 도착해 저장값을 덮지 않도록 먼저 취소한다.
      await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
      queryClient.setQueryData<typeof savedTask>(detailKey, (cached) => cached && savedTask);
      return initial.taskId;
    }
    const serializedBody = JSON.stringify(body);
    const previousAttempt = idempotencyAttemptRef.current;
    const idempotencyAttempt =
      previousAttempt?.body === serializedBody ? previousAttempt : { body: serializedBody, key: crypto.randomUUID() };
    idempotencyAttemptRef.current = idempotencyAttempt;
    return createTaskMutation.mutateAsync({
      body,
      headers: { 'Idempotency-Key': idempotencyAttempt.key },
    });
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
            void submitAppForm(taskForm);
          }}
          className="flex max-h-[max(11rem,calc(90dvh-7.5rem))] min-w-0 flex-col gap-3"
        >
          <div className="-mx-1.5 grid min-h-0 gap-3 overflow-y-auto px-1.5 py-1.5">
            <taskForm.AppField name="taskNm">
              {(field) => <field.Input id="task-title" ref={titleRef} label="제목" maxLength={200} />}
            </taskForm.AppField>
            <taskForm.AppField name="taskDesc">
              {(field) => <field.Textarea id="task-description" label="설명" rows={2} compact />}
            </taskForm.AppField>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] items-start gap-3">
              <taskForm.AppField name="taskSt">
                {(field) => (
                  <field.Select id="task-status" ref={statusRef} label="업무 상태" options={taskStatusOptionList} />
                )}
              </taskForm.AppField>
              <taskForm.AppField name="taskAmt">
                {(field) => <field.NumberInput id="task-amount" ref={amountRef} label="금액" step="any" />}
              </taskForm.AppField>
            </div>
          </div>
          {saveErrorMessage ? <Alert tone="error">{saveErrorMessage}</Alert> : null}
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line pt-3">
            <Button
              type="button"
              tone="secondary"
              disabled={createTaskMutation.isPending || updateTaskMutation.isPending}
              onClick={handleCloseEditor}
            >
              취소
            </Button>
            <taskForm.SubmitButton label="업무 저장" pendingLabel="저장 중…" />
          </div>
        </form>
      </taskForm.AppForm>
    </Modal>
  );
};

export type { TaskEditorProps };
export { TaskEditor };
