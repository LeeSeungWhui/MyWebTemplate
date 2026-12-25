/**
 * 파일명: src/features/tasks/TaskEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 생성·수정 폼과 모달 내 저장 상태
 */

import { Button } from '@myweb/ui/Button';
import { focusInvalidField, getFieldError, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Modal } from '@myweb/ui/Modal';
import { useQueryClient } from '@tanstack/react-query';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { CREATE_TASK, GET_TASK, UPDATE_TASK } from '../../features/tasks/taskOperations.ts';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import { parseDecimal } from '../../lib/parseDecimal.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';
import type { EditedFields } from './buildTaskChanges.ts';
import { buildTaskChanges } from './buildTaskChanges.ts';
import { invalidAmountMessage } from './invalidAmountMessage.ts';
import type { TaskEdit } from './parseTaskBody.ts';
import type { Task } from './readTask.ts';
import { taskStatusOptionList } from './taskStatusOptionList.ts';
import type { TaskInput } from './taskValidation.ts';
import { taskValidation } from './taskValidation.ts';

const TASK_EDITOR_FORM_ID = 'task-editor-form';

/** 업무 편집 대화상자 계약 */
interface TaskEditorProps {
  /** 수정 대상이며 없으면 신규 생성 */
  initial?: Task;
  /** 이미 받은 값으로 연 뒤 재조회가 실패했을 때의 안내 */
  loadErrorMessage?: string;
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
 * @description 폼 검증, 바뀐 항목만 수정, 요청 중복 방지 및 같은 입력 재시도의 멱등성 키 유지
 * @param props - 수정 대상, 닫기 요청, 저장 완료 통지
 * @returns 입력·오류·처리 중 상태를 포함한 업무 편집 대화상자
 * @throws 없음
 */
const TaskEditor = ({ initial, loadErrorMessage = '', onClose, onMissing, onSaved }: TaskEditorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const queryClient = useQueryClient();
  const createTaskMutation = Api.usePost(CREATE_TASK, {
    inlineError: true,
    showLoading: false,
  });
  const updateTaskMutation = Api.usePost(UPDATE_TASK, {
    inlineError: true,
    showLoading: false,
  });

  /* 3. UI·폼 ====================================================================================================================== */
  const [saveErrorMessage, setSaveErrorMessage] = useState('');
  /** 처음 조작한 시점의 업무. 편집 중에 상세가 다시 조회돼도 비교 기준과 화면 값이 어긋나지 않게 함 */
  const [touchedTask, setTouchedTask] = useState<Task>();
  const editedTask = touchedTask ?? initial;
  const idempotencyAttemptRef = useRef<IdempotencyAttempt | null>(null);
  /** 직전 수정 요청의 본문. 응답을 받지 못한 저장이 서버에는 반영됐을 수 있어 재시도에서 다시 확인함 */
  const sentChangesRef = useRef<TaskEdit>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(TASK_EDITOR_FORM_ID);
  const taskForm = useAppForm({
    formId: TASK_EDITOR_FORM_ID,
    defaultValues: {
      taskNm: editedTask?.taskNm ?? '',
      taskDesc: editedTask?.taskDesc ?? '',
      taskSt: String(editedTask?.taskSt ?? 'ready'),
      taskAmt: editedTask?.taskAmt ?? '0',
    },
    validators: {
      onSubmit: taskValidation,
      /** @description 저장된 금액을 그대로 둔 수정은 통과시키고 새로 입력한 금액만 입력 자릿수까지 검사 */
      onSubmitAsync: ({ value }) =>
        value.taskAmt.trim() === editedTask?.taskAmt || parseDecimal(value.taskAmt) !== undefined
          ? undefined
          : { fields: { taskAmt: invalidAmountMessage } },
    },
    /** @description 폼이 새 조회값을 받지 않기 시작하는 첫 조작에서 비교 기준도 고정 */
    listeners: {
      onBlur: () => {
        if (!touchedTask) setTouchedTask(initial);
      },
      onChange: () => {
        if (!touchedTask) setTouchedTask(initial);
      },
    },
    onSubmitInvalid: ({ formApi }) => {
      const titleIssue = getFieldError(formApi, 'taskNm');
      if (!validate(titleIssue === undefined, titleIssue, titleRef)) return;
      const statusIssue = getFieldError(formApi, 'taskSt');
      if (!validate(statusIssue === undefined, statusIssue, statusRef)) return;
      const amountIssue = getFieldError(formApi, 'taskAmt');
      if (!validate(amountIssue === undefined, amountIssue, amountRef)) return;
      focusInvalidField(TASK_EDITOR_FORM_ID);
    },
    /** @description 신규 업무는 전체를, 수정은 바뀐 항목만 저장. 바뀐 항목이 없으면 요청 없이 닫음 */
    onSubmit: async ({ value, formApi }) => {
      setSaveErrorMessage('');
      const taskBody = taskValidation.parse(value);
      const editedFieldsObj: EditedFields = {
        taskNm: formApi.getFieldMeta('taskNm')?.isDirty ?? false,
        taskDesc: formApi.getFieldMeta('taskDesc')?.isDirty ?? false,
        taskSt: formApi.getFieldMeta('taskSt')?.isDirty ?? false,
        taskAmt: formApi.getFieldMeta('taskAmt')?.isDirty ?? false,
      };
      try {
        const taskId = await persistTask(taskBody, editedFieldsObj);
        if (taskId === undefined) onClose();
        else onSaved(taskId, !initial);
      } catch (saveError) {
        if (initial && onMissing && extractApiError(saveError).code === 'TASK_404_NOT_FOUND') {
          onMissing(initial.taskId, describeApiError(saveError));
          return;
        }
        setSaveErrorMessage(describeApiError(saveError));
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
   * @description 안정 ID로 바뀐 항목만 수정하거나 같은 신규 입력의 멱등성 키 사용
   * @param body - 검증된 업무 저장 본문
   * @param edited - 항목별 사용자 수정 여부
   * @returns 저장 또는 생성된 업무 식별자. 바뀐 항목이 없어 요청하지 않았으면 undefined
   * @throws 저장 실패 시 업무 요청 오류 전파
   */
  const persistTask = async (body: TaskInput, edited: EditedFields): Promise<number | undefined> => {
    if (editedTask) {
      const { taskId } = editedTask;
      const changes = buildTaskChanges(editedTask, body, edited, sentChangesRef.current);
      if (Object.keys(changes).length === 0) return undefined;
      sentChangesRef.current = changes;
      const savedTask = await updateTaskMutation.mutateAsync({ body: changes, path: { taskId } });
      const detailKey = queryKey(GET_TASK, { path: { taskId } });
      // 저장 전에 시작한 상세 조회가 늦게 도착해 저장값을 덮지 않도록 먼저 취소한다.
      await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
      queryClient.setQueryData<typeof savedTask>(detailKey, (cached) => cached && savedTask);
      return taskId;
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
                {(field) => <field.Input id="task-amount" ref={amountRef} label="금액" inputMode="decimal" />}
              </taskForm.AppField>
            </div>
          </div>
          <ErrorAlert message={loadErrorMessage} />
          <ErrorAlert message={saveErrorMessage} />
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
