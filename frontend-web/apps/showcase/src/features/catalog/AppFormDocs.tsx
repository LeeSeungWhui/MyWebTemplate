/**
 * 파일명: src/features/catalog/AppFormDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 제출 폼과 안정 ID 목록을 useAppForm·useImmer로 구성하는 예제
 */

import { Button } from '@myweb/ui/Button';
import { firstFieldError, focusInvalidField, submitAppForm, useValidation } from '@myweb/ui/form';
import type { JSX } from 'react';
import { useRef } from 'react';
import { useImmer } from 'use-immer';
import { useAppForm } from '../../lib/form/useAppForm.ts';
import { taskValidation } from './taskValidation.ts';

const TASK_FORM_ID = 'doc-task-form';

/** 업무 폼 값 계약 */
interface TaskFormValues {
  /** 새 업무 이름 */
  title: string;
}

/** 목록 업무 계약 */
interface TaskRow {
  /** 안정 업무 식별자 */
  id: string;
  /** 업무 이름 */
  title: string;
}

const INITIAL_FORM_VALUES: TaskFormValues = { title: '' };
const INITIAL_TASK_LIST: readonly TaskRow[] = [{ id: 'task-1', title: '목록에 들어 있는 첫 업무' }];

/**
 * @description 제출 폼과 안정 ID 목록을 useAppForm·useImmer로 구성하는 예제
 * @returns 추가·제거·개수 표시가 있는 업무 목록 예제
 * @throws 없음
 */
const AppFormDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [taskList, updateTaskList] = useImmer<TaskRow[]>(INITIAL_TASK_LIST.map((row) => ({ ...row })));
  const titleRef = useRef<HTMLInputElement>(null);
  const validate = useValidation(TASK_FORM_ID);
  const form = useAppForm({
    formId: TASK_FORM_ID,
    defaultValues: INITIAL_FORM_VALUES,
    validators: { onSubmit: taskValidation },
    /** @description 첫 오류 필드로 포커스 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const titleIssue = firstFieldError(formApi.getFieldMeta('title')?.errors ?? []);
      if (!validate(titleIssue === undefined, titleIssue, titleRef)) return;
      focusInvalidField(TASK_FORM_ID);
    },
    /** @description Zod 검사 뒤 안정 ID를 가진 목록에 새 업무 추가 */
    onSubmit: ({ value, formApi }) => {
      const parsedValue = taskValidation.parse(value);
      updateTaskList((draft) => {
        draft.push({ id: crypto.randomUUID(), title: parsedValue.title });
      });
      formApi.reset();
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 목록에서 선택한 안정 ID의 업무 제거
   * @param id - 제거할 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleRemoveTask = (id: string): void => {
    updateTaskList((draft) => {
      const rowIndex = draft.findIndex((row) => row.id === id);
      if (rowIndex >= 0) draft.splice(rowIndex, 1);
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-3">
      <form.AppForm>
        <form
          id={TASK_FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (form.state.isSubmitting) return;
            void submitAppForm(form);
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="min-w-[14rem] flex-1">
            <form.AppField name="title">
              {(field) => <field.Input id="doc-task-title" ref={titleRef} label="새 업무 이름" maxLength={100} />}
            </form.AppField>
          </div>
          <form.SubmitButton label="목록에 추가" pendingLabel="추가 중…" />
        </form>
      </form.AppForm>
      <ul aria-label="작성한 업무" className="divide-y divide-line border-y border-line">
        {taskList.map((task) => (
          <li key={task.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 wrap-anywhere">{task.title}</span>
            <Button
              type="button"
              size="sm"
              tone="secondary"
              aria-label={`${task.title} 제거`}
              onClick={() => handleRemoveTask(task.id)}
            >
              제거
            </Button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-muted">
        목록에 {taskList.length}개 업무
      </p>
    </div>
  );
};

export { AppFormDocs };
