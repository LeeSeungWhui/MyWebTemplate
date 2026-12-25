/**
 * 파일명: src/routes/_protected/dashboard/tasks/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 조회, URL 필터 및 조합 중 입력을 보존하는 보호 화면
 */

import { Alert } from '@myweb/ui/Alert';
import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Confirm } from '@myweb/ui/Confirm';
import { Empty } from '@myweb/ui/Empty';
import { firstFieldError, focusInvalidField, submitAppForm, useAppForm, useValidation } from '@myweb/ui/form';
import { Pagination } from '@myweb/ui/Pagination';
import type { SelectOption } from '@myweb/ui/Select';
import { Skeleton } from '@myweb/ui/Skeleton';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Toast } from '@myweb/ui/Toast';
import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useImmer } from 'use-immer';
import { TaskDetails } from '../../../../features/tasks/TaskDetails.tsx';
import { TaskEditor } from '../../../../features/tasks/TaskEditor.tsx';
import { TaskUpdateEditor } from '../../../../features/tasks/TaskUpdateEditor.tsx';
import { taskFilterValidation } from '../../../../features/tasks/taskFilterValidation.ts';
import { DELETE_TASK, GET_TASK, LIST_TASKS } from '../../../../features/tasks/taskOperations.ts';
import { refreshTaskQueries } from '../../../../features/tasks/taskQueries.ts';
import { taskStatusLabelMap } from '../../../../features/tasks/taskStatusLabelMap.ts';
import { taskStatusOptionList } from '../../../../features/tasks/taskStatusOptionList.ts';
import { taskStatusToneMap } from '../../../../features/tasks/taskStatusToneMap.ts';
import type { ApiRouteContext } from '../../../../lib/api/client.ts';
import { extractApiError } from '../../../../lib/api/extractApiError.ts';
import * as Api from '../../../../lib/api/index.ts';
import { queryKey } from '../../../../lib/api/queryKey.ts';
import { formatDecimal } from '../../../../lib/formatDecimal.ts';
import type { TaskSearch } from './-loader.ts';

const TASK_FILTER_FORM_ID = 'task-filter-form';
const TASK_ROW_CLASS_NAME =
  'gap-x-3 px-3 tablet:grid-cols-[minmax(0,1fr)_5rem_minmax(5rem,20%)_7.5rem] tablet:px-4 desktop:gap-x-6 desktop:px-5';
const PAGE_SIZE_VALUE_LIST = [1, 5, 10, 20, 50];
const filterStatusOptionList: SelectOption[] = [{ value: '', label: '전체 상태' }, ...taskStatusOptionList];
const pageSizeOptionList: SelectOption[] = PAGE_SIZE_VALUE_LIST.map((pageSizeValue) => ({
  value: String(pageSizeValue),
  label: `${pageSizeValue}개`,
}));

/** 펼친 업무 항목 */
interface TaskExpansionItem {
  /** 펼친 업무 식별자 */
  taskId: number;
}

/** 업무 대화상자 상태 */
interface TaskDialogState {
  /** 열린 대화상자 종류 */
  kind?: 'create' | 'update' | 'delete';
  /** 수정·삭제 대상 업무 식별자 */
  taskId?: number;
}

/** 목록 위에 표시하는 업무 처리 안내 */
interface TaskNotice {
  /** 안내 문구 */
  message: string;
  /** 안내 톤 */
  tone: 'info' | 'error';
}

/** 업무 목록 화면 계약 */
interface TasksViewProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
  /** 적용된 URL 검색 상태 */
  search: TaskSearch;
  /** 다음 URL 검색 적용 */
  onSearch: (nextSearch: TaskSearch, replace?: boolean) => Promise<void>;
}

/**
 * @description 실제 업무 CRUD와 URL에 적용되는 검색 및 페이지 이동 화면
 * @param props - 라우터 문맥, 적용 검색, 검색 적용 콜백
 * @returns 필터·목록·상세·대화상자를 포함한 보호 화면
 * @throws 없음
 */
const TasksView = ({ context, search, onSearch }: TasksViewProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const taskListQuery = Api.useGet(LIST_TASKS, {
    query: { q: search.q, taskSt: search.taskSt, page: search.page, size: search.pageSize },
  });
  const deleteTaskMutation = Api.usePost(DELETE_TASK, { showLoading: false });
  const taskListResult = taskListQuery.data?.result;
  const taskItemList = taskListResult?.taskList ?? [];
  const taskMetaObj = taskListResult?.listMetaObj;
  const appliedPage = search.page ?? 1;
  const appliedPageSize = taskMetaObj?.size ?? search.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil((taskMetaObj?.totalCount ?? 0) / appliedPageSize));
  const hasOverrun = taskMetaObj !== undefined && appliedPage > totalPages;
  const isListReady = taskListQuery.isSuccess && !hasOverrun;
  const hasFilters = Boolean(search.q || search.taskSt);
  const canRecover =
    hasOverrun &&
    taskListQuery.isSuccess &&
    taskListQuery.fetchStatus === 'idle' &&
    !taskListQuery.isStale &&
    !taskListQuery.isPlaceholderData &&
    taskMetaObj.page === appliedPage &&
    taskMetaObj.q === (search.q ?? '') &&
    taskMetaObj.taskSt === (search.taskSt ?? '');

  /* 3. UI·폼 ====================================================================================================================== */
  const [expandedTaskList, updateExpandedTaskList] = useImmer<TaskExpansionItem[]>([]);
  const [taskDialogState, updateTaskDialogState] = useImmer<TaskDialogState>({});
  const [taskNotice, setTaskNotice] = useState<TaskNotice>();
  const newTaskButtonRef = useRef<HTMLButtonElement>(null);
  const removedTaskFocusRef = useRef<number | undefined>(undefined);
  const keywordRef = useRef<HTMLInputElement>(null);
  const recoveryRef = useRef<typeof taskMetaObj>(undefined);
  const statusRef = useRef<HTMLSelectElement>(null);
  const pageSizeRef = useRef<HTMLSelectElement>(null);
  const validate = useValidation(TASK_FILTER_FORM_ID);
  const filterForm = useAppForm({
    formId: TASK_FILTER_FORM_ID,
    defaultValues: {
      keyword: search.q ?? '',
      taskSt: search.taskSt ?? '',
      pageSize: String(appliedPageSize),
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
    /** @description 제출 초안을 첫 페이지 검색 URL로 적용 */
    onSubmit: async ({ value }) => {
      const filterValues = taskFilterValidation.parse(value);
      await onSearch({
        q: filterValues.keyword || undefined,
        taskSt: filterValues.taskSt || undefined,
        page: 1,
        pageSize: Number(filterValues.pageSize),
      });
    },
  });
  const pageSizeChoiceList = pageSizeOptionList.some(({ value }) => value === String(appliedPageSize))
    ? pageSizeOptionList
    : [...pageSizeOptionList, { value: String(appliedPageSize), label: `${appliedPageSize}개` }];

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 목록 순서가 아닌 안정 업무 ID로 상세 열림 상태 전환
   * @param taskId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleToggleDetails = (taskId: number): void => {
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.taskId === taskId);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
      else expandedDraft.push({ taskId });
    });
  };

  /**
   * @description 신규 업무 대화상자 열기
   * @returns 없음
   * @throws 없음
   */
  const handleOpenCreate = (): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'create';
      dialogDraft.taskId = undefined;
    });
  };

  /**
   * @description 지정한 업무의 수정 대화상자 열기
   * @param taskId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenUpdate = (taskId: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'update';
      dialogDraft.taskId = taskId;
    });
  };

  /**
   * @description 지정한 업무의 삭제 확인 대화상자 열기
   * @param taskId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDelete = (taskId: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'delete';
      dialogDraft.taskId = taskId;
    });
  };

  /**
   * @description 열린 업무 대화상자 상태 해제
   * @returns 없음
   * @throws 없음
   */
  const handleCloseDialog = (): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = undefined;
      dialogDraft.taskId = undefined;
    });
  };

  /**
   * @description 생성·수정 확정 뒤 대화상자 종료와 현재 및 나머지 검색 키 갱신
   * @param taskId - 저장된 업무 식별자
   * @param isNew - 신규 생성 여부
   * @returns 없음
   * @throws 없음
   */
  const handleSavedTask = (taskId: number, isNew: boolean): void => {
    handleCloseDialog();
    setTaskNotice({ message: isNew ? '업무를 등록했습니다.' : '업무를 수정했습니다.', tone: 'info' });
    void refreshTaskQueries(context, taskId);
  };

  /**
   * @description 삭제된 행을 모든 목록에서 먼저 제외하고 건수와 페이지는 서버에서 다시 확정
   * @param taskId - 더 이상 접근할 수 없는 업무 식별자
   * @param notice - 목록 위에 표시할 안내. 중앙 알람이 이미 알렸으면 생략
   * @returns 없음
   * @throws 없음
   */
  const handleRemovedTask = (taskId: number, notice?: TaskNotice): void => {
    removedTaskFocusRef.current = taskId;
    updateTaskDialogState((dialogDraft) => {
      if (dialogDraft.taskId === taskId) return {};
    });
    setTaskNotice(notice);
    context.queryClient.setQueriesData<typeof taskListQuery.data>({ queryKey: queryKey(LIST_TASKS) }, (previous) => {
      if (!previous?.result.taskList.some((task) => task.taskId === taskId)) return undefined;
      const taskList = previous.result.taskList.filter((task) => task.taskId !== taskId);
      return { ...previous, result: { ...previous.result, taskList } };
    });
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.taskId === taskId);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
    });
    void refreshTaskQueries(context);
    context.queryClient.removeQueries({
      queryKey: queryKey(GET_TASK, { path: { taskId } }),
      exact: true,
    });
  };

  /**
   * @description 상세·수정 중 이미 삭제된 업무로 확인된 행을 제외하고 서버 안내를 한 번 표시
   * @param taskId - 더 이상 접근할 수 없는 업무 식별자
   * @param message - 서버 오류 안내
   * @returns 없음
   * @throws 없음
   */
  const handleMissingTask = (taskId: number, message: string): void => {
    handleRemovedTask(taskId, { message, tone: 'error' });
  };

  /**
   * @description 삭제가 확정된 행 제외. 실패는 중앙 알람이 알리므로 이전 안내만 지우고 이미 삭제된 업무의 행도 제외
   * @param taskId - 삭제할 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleDeleteTask = async (taskId: number): Promise<void> => {
    try {
      await deleteTaskMutation.mutateAsync({ path: { taskId } });
    } catch (deleteError) {
      if (extractApiError(deleteError).code === 'TASK_404_NOT_FOUND') handleRemovedTask(taskId);
      else setTaskNotice(undefined);
      return;
    }
    handleRemovedTask(taskId, { message: '업무를 삭제했습니다.', tone: 'info' });
  };

  /**
   * @description 확인 대화상자의 삭제 대상 확정
   * @returns 없음
   * @throws 없음
   */
  const handleConfirmDelete = (): void => {
    if (taskDialogState.kind !== 'delete' || taskDialogState.taskId === undefined) return;
    void handleDeleteTask(taskDialogState.taskId);
  };

  /**
   * @description 빈 검색의 적용 조건과 입력 초안을 지우고 적용된 페이지 크기로 첫 페이지 조회
   * @returns 없음
   * @throws 없음
   */
  const handleClearFilters = (): void => {
    filterForm.reset({ keyword: '', taskSt: '', pageSize: String(appliedPageSize) });
    keywordRef.current?.focus();
    void onSearch({ page: 1, pageSize: search.pageSize });
  };

  /**
   * @description 페이지 번호만 바꿔 적용 검색 상태 유지
   * @param nextPage - 이동할 페이지 번호
   * @returns 없음
   * @throws 없음
   */
  const handlePageChange = (nextPage: number): void => {
    void onSearch({
      q: search.q,
      taskSt: search.taskSt,
      page: Math.min(nextPage, totalPages),
      pageSize: search.pageSize,
    });
  };

  /**
   * @description 실패한 업무 목록 조회를 다시 요청
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = (): void => {
    void taskListQuery.refetch();
  };

  /**
   * @description 표시 중인 성공·실패 안내 해제
   * @returns 없음
   * @throws 없음
   */
  const handleCloseToast = (): void => {
    setTaskNotice(undefined);
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 삭제된 행과 해당 대화상자가 모두 사라진 뒤, 초점이 유실된 경우에만 복구 */
  useEffect(() => {
    const taskId = removedTaskFocusRef.current;
    if (taskId === undefined || taskDialogState.taskId === taskId) return;
    if (taskListResult?.taskList.some((task) => task.taskId === taskId)) return;
    removedTaskFocusRef.current = undefined;
    if (taskDialogState.kind) return;
    const focused = document.activeElement;
    if (focused === document.body || focused?.closest('dialog:not([open])')) newTaskButtonRef.current?.focus();
  }, [taskDialogState, taskListResult]);

  /** @description 현재 검색의 성공 응답으로만 범위 초과 URL을 교체하고 도착 페이지 재조회 */
  useEffect(() => {
    if (!hasOverrun) recoveryRef.current = undefined;
    if (!canRecover || recoveryRef.current === taskMetaObj) return;
    recoveryRef.current = taskMetaObj;
    void context.queryClient.invalidateQueries({
      queryKey: queryKey(LIST_TASKS, {
        query: { q: search.q, taskSt: search.taskSt, page: totalPages, size: search.pageSize },
      }),
      exact: true,
      refetchType: 'none',
    });
    void onSearch({ q: search.q, taskSt: search.taskSt, page: totalPages, pageSize: search.pageSize }, true);
  }, [canRecover, context, hasOverrun, onSearch, search, taskMetaObj, totalPages]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-5 py-4 tablet:space-y-6 tablet:py-6 desktop:py-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading font-bold desktop:text-[1.875rem] desktop:leading-10">업무 목록</h1>
        <Button id="new-task" type="button" ref={newTaskButtonRef} onClick={handleOpenCreate}>
          업무 추가
        </Button>
      </div>
      <Toast
        message={taskNotice?.message}
        tone={taskNotice?.tone}
        returnFocusRef={newTaskButtonRef}
        position="inline"
        onClose={handleCloseToast}
      />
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
              <field.Select
                id="task-filter-status"
                ref={statusRef}
                label="상태 필터"
                options={filterStatusOptionList}
              />
            )}
          </filterForm.AppField>
          <filterForm.AppField name="pageSize">
            {(field) => (
              <field.Select
                id="task-filter-size"
                ref={pageSizeRef}
                label="페이지당 업무"
                options={pageSizeChoiceList}
              />
            )}
          </filterForm.AppField>
          <div className="col-span-2 grid tablet:col-span-1">
            <filterForm.SubmitButton label="필터 적용" pendingLabel="적용 중…" />
          </div>
        </form>
      </filterForm.AppForm>
      <section aria-label="검색 결과" className="space-y-3">
        {taskListQuery.isPending || (hasOverrun && !taskListQuery.isError) ? (
          <div className="grid gap-3">
            <p role="status" className="text-sm text-muted">
              업무 목록을 불러오는 중입니다.
            </p>
            <Skeleton />
            <Skeleton />
          </div>
        ) : null}
        {taskListQuery.isError ? (
          <div className="space-y-3">
            <Alert tone="error">업무 목록을 불러오지 못했습니다.</Alert>
            <Button type="button" tone="secondary" loading={taskListQuery.isFetching} onClick={handleRetry}>
              다시 시도
            </Button>
          </div>
        ) : null}
        {isListReady && taskMetaObj ? (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <p role="status" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <strong className="font-semibold text-content tabular-nums">업무 {taskMetaObj.totalCount}건</strong>
              {search.q ? <span className="max-w-full wrap-anywhere">검색어: {search.q}</span> : null}
              {search.taskSt ? <span>상태: {taskStatusLabelMap[search.taskSt]}</span> : null}
              {taskListQuery.isFetching ? <span>새로고침 중…</span> : null}
            </p>
            {hasFilters ? (
              <Button type="button" tone="secondary" size="sm" onClick={handleClearFilters}>
                필터 초기화
              </Button>
            ) : null}
          </div>
        ) : null}
        {isListReady && !taskListQuery.isFetching && taskItemList.length === 0 ? (
          <Empty
            title={hasFilters ? '조건에 맞는 업무가 없습니다.' : '등록된 업무가 없습니다.'}
            description={
              hasFilters ? '검색어를 바꾸거나 필터를 초기화해 보세요.' : '업무 추가를 눌러 첫 업무를 등록해 보세요.'
            }
          />
        ) : null}
        {isListReady && taskItemList.length > 0 ? (
          <div className={surfaceClassName}>
            <div
              aria-hidden="true"
              className={`hidden rounded-t-lg border-b border-line bg-surface-subtle py-2 text-xs font-semibold text-muted tablet:grid ${TASK_ROW_CLASS_NAME}`}
            >
              <span>업무명</span>
              <span>상태</span>
              <span className="text-right">금액</span>
              <span className="text-right">관리</span>
            </div>
            <ul aria-busy={taskListQuery.isFetching} className="divide-y divide-line">
              {taskItemList.map((taskRow) => {
                const isExpanded = expandedTaskList.some((entry) => entry.taskId === taskRow.taskId);
                const detailsId = `task-details-${taskRow.taskId}`;
                return (
                  <li
                    key={taskRow.taskId}
                    className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 py-3 tablet:py-2.5 ${TASK_ROW_CLASS_NAME}`}
                  >
                    <Button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      tone="link"
                      size="sm"
                      onClick={() => handleToggleDetails(taskRow.taskId)}
                      className="min-w-0 text-left wrap-anywhere break-keep underline-offset-[0.25rem] before:size-2 before:shrink-0 before:-rotate-45 before:border-r before:border-b hover:underline aria-expanded:before:rotate-45"
                    >
                      {taskRow.taskNm}
                    </Button>
                    <span>
                      <Badge tone={taskStatusToneMap[taskRow.taskSt]}>{taskStatusLabelMap[taskRow.taskSt]}</Badge>
                    </span>
                    <span className="min-w-0 text-sm tabular-nums wrap-anywhere tablet:text-right">
                      <span className="sr-only">금액: </span>
                      {formatDecimal(taskRow.taskAmt)}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        aria-label={`${taskRow.taskNm} 수정`}
                        tone="secondary"
                        size="sm"
                        disabled={deleteTaskMutation.isPending}
                        onClick={() => handleOpenUpdate(taskRow.taskId)}
                      >
                        수정
                      </Button>
                      <Button
                        type="button"
                        aria-label={`${taskRow.taskNm} 삭제`}
                        tone="secondary"
                        size="sm"
                        disabled={deleteTaskMutation.isPending}
                        onClick={() => handleOpenDelete(taskRow.taskId)}
                      >
                        삭제
                      </Button>
                    </div>
                    <div
                      id={detailsId}
                      hidden={!isExpanded}
                      className="col-span-full min-w-0 rounded-md bg-surface-subtle p-4"
                    >
                      {isExpanded ? (
                        <TaskDetails
                          taskId={taskRow.taskId}
                          isEditing={taskDialogState.kind === 'update' && taskDialogState.taskId === taskRow.taskId}
                          onMissing={handleMissingTask}
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {isListReady && totalPages > 1 ? (
          <Pagination page={appliedPage} totalPages={totalPages} onPageChange={handlePageChange} />
        ) : null}
      </section>
      {taskDialogState.kind === 'create' ? <TaskEditor onClose={handleCloseDialog} onSaved={handleSavedTask} /> : null}
      {taskDialogState.kind === 'update' && taskDialogState.taskId !== undefined ? (
        <TaskUpdateEditor
          taskId={taskDialogState.taskId}
          onClose={handleCloseDialog}
          onMissing={handleMissingTask}
          onSaved={handleSavedTask}
        />
      ) : null}
      <Confirm
        open={taskDialogState.kind === 'delete'}
        title="업무 삭제"
        message="이 업무를 삭제하면 되돌릴 수 없습니다."
        tone="danger"
        confirmLabel="업무 삭제 확인"
        onClose={handleCloseDialog}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
};

export { TasksView };
