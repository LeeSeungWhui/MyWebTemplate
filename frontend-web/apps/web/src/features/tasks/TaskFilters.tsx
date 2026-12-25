/**
 * 파일명: src/features/tasks/TaskFilters.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 검색 조건 입력과 첫 오류 안내
 */

import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import type { SelectOption } from '@myweb/ui/Select';
import { type JSX, useRef } from 'react';
import { taskFilterValidation } from './taskFilterValidation.ts';
import { taskStatusOptionList } from './taskStatusOptionList.ts';
import type { TaskFilterValues } from './useFilterForm.ts';

const TASK_FILTER_FORM_ID = 'task-filter-form';
const filterStatusOptionList: SelectOption[] = [{ value: '', label: '전체 상태' }, ...taskStatusOptionList];
const pageSizeValueList = [1, 5, 10, 20, 50];

/** 업무 필터 폼 계약 */
interface TaskFiltersProps {
  /** 폼을 여는 시점의 필터 */
  filters: TaskFilterValues;
  /** 검증한 필터를 첫 쪽부터 적용 */
  onApply: (filters: TaskFilterValues) => Promise<void>;
}

/**
 * @description 제출할 때만 적용되는 검색어·상태·쪽 크기 입력
 * @param props - 시작 필터와 적용 요청
 * @returns 업무 필터 폼
 * @throws 없음
 */
const TaskFilters = ({ filters, onApply }: TaskFiltersProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const openedPageSize = filters.pageSize ?? 20;
  const pageSizeOptionList: SelectOption[] = (
    pageSizeValueList.includes(openedPageSize) ? pageSizeValueList : [...pageSizeValueList, openedPageSize]
  ).map((pageSizeValue) => ({ value: String(pageSizeValue), label: `${pageSizeValue}개` }));

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const keywordRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLSelectElement>(null);
  const pageSizeRef = useRef<HTMLSelectElement>(null);
  const validate = useValidation(TASK_FILTER_FORM_ID);
  const filterForm = useAppForm({
    formId: TASK_FILTER_FORM_ID,
    defaultValues: {
      keyword: filters.q ?? '',
      taskSt: String(filters.taskSt ?? ''),
      pageSize: String(openedPageSize),
    },
    validators: { onSubmit: taskFilterValidation },
    onSubmitInvalid: ({ formApi }) => {
      const keywordIssue = firstFieldError(formApi.getFieldMeta('keyword')?.errors ?? []);
      if (!validate(keywordIssue === undefined, keywordIssue, keywordRef)) return;
      const statusIssue = firstFieldError(formApi.getFieldMeta('taskSt')?.errors ?? []);
      if (!validate(statusIssue === undefined, statusIssue, statusRef)) return;
      const pageSizeIssue = firstFieldError(formApi.getFieldMeta('pageSize')?.errors ?? []);
      if (!validate(pageSizeIssue === undefined, pageSizeIssue, pageSizeRef)) return;
      focusInvalidField(TASK_FILTER_FORM_ID);
    },
    /** @description 제출한 초안만 검증해 적용 */
    onSubmit: async ({ value }) => {
      const filterValues = taskFilterValidation.parse(value);
      await onApply({
        q: filterValues.keyword || undefined,
        taskSt: filterValues.taskSt || undefined,
        pageSize: Number(filterValues.pageSize),
      });
    },
  });

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <filterForm.AppForm>
      <form
        id={TASK_FILTER_FORM_ID}
        noValidate
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (filterForm.state.isSubmitting) return;
          void submitAppForm(filterForm);
        }}
        className="grid grid-cols-2 items-end gap-2.5 border-b border-line pb-4 tablet:grid-cols-[minmax(0,1fr)_7.5rem_6.5rem_auto] desktop:grid-cols-[minmax(0,1fr)_10rem_9rem_auto] desktop:gap-3"
      >
        <div className="col-span-2 min-w-0 tablet:col-span-1">
          <filterForm.AppField name="keyword">
            {(field) => (
              <field.Input
                id="task-filter"
                type="search"
                ref={keywordRef}
                label="업무 검색"
                placeholder="검색어 입력"
                maxLength={100}
              />
            )}
          </filterForm.AppField>
        </div>
        <filterForm.AppField name="taskSt">
          {(field) => (
            <field.Select id="task-filter-status" ref={statusRef} label="상태 필터" options={filterStatusOptionList} />
          )}
        </filterForm.AppField>
        <filterForm.AppField name="pageSize">
          {(field) => (
            <field.Select id="task-filter-size" ref={pageSizeRef} label="페이지당 업무" options={pageSizeOptionList} />
          )}
        </filterForm.AppField>
        <div className="col-span-2 grid tablet:col-span-1">
          <filterForm.SubmitButton label="필터 적용" pendingLabel="적용 중…" />
        </div>
      </form>
    </filterForm.AppForm>
  );
};

export type { TaskFiltersProps };
export { TaskFilters };
