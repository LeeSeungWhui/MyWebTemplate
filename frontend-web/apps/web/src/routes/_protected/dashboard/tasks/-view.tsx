/**
 * 파일명: src/routes/_protected/dashboard/tasks/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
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
import { TaskDetails } from '../../../../features/tasks/TaskDetails';
import { TaskEditor } from '../../../../features/tasks/TaskEditor';
import { TaskUpdateEditor } from '../../../../features/tasks/TaskUpdateEditor';
import { taskAmountFormat } from '../../../../features/tasks/taskAmountFormat';
import { taskFilterValidation } from '../../../../features/tasks/taskFilterValidation';
import { DELETE_TASK, GET_TASK, LIST_TASKS } from '../../../../features/tasks/taskOperations';
import { refreshTaskQueries } from '../../../../features/tasks/taskQueries';
import { taskStatusLabelMap } from '../../../../features/tasks/taskStatusLabelMap';
import { taskStatusOptionList } from '../../../../features/tasks/taskStatusOptionList';
import { taskStatusToneMap } from '../../../../features/tasks/taskStatusToneMap';
import * as Api from '../../../../lib/api';
import type { ApiRouteContext } from '../../../../lib/api/client';
import { extractApiError } from '../../../../lib/api/extractApiError';
import { queryKey } from '../../../../lib/api/queryKey';
import { isRetiredTaskSearch, type TaskSearch } from './-loader';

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
  dataNo: number;
}

/** 업무 대화상자 상태 */
interface TaskDialogState {
  /** 열린 대화상자 종류 */
  kind?: 'create' | 'update' | 'delete';
  /** 수정·삭제 대상 업무 식별자 */
  dataNo?: number;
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
  const reselect = isRetiredTaskSearch(search);
  const taskListQuery = Api.useGet(
    LIST_TASKS,
    { query: { q: search.q, statCd: search.statCd, page: search.page, size: search.pageSize } },
    { enabled: !reselect },
  );
  const deleteTaskMutation = Api.usePost(DELETE_TASK, {
    silentError: true,
    showLoading: false,
  });
  const taskListResult = reselect ? undefined : taskListQuery.data?.result;
  const taskItemList = taskListResult?.dataTemplateList ?? [];
  const taskMetaObj = taskListResult?.listMetaObj;
  const appliedPage = search.page ?? 1;
  const appliedPageSize = taskMetaObj?.size ?? search.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil((taskMetaObj?.totalCount ?? 0) / appliedPageSize));
  const hasOverrun = taskMetaObj !== undefined && appliedPage > totalPages;
  const isListReady = !reselect && taskListQuery.isSuccess && !hasOverrun;
  const hasFilters = Boolean(search.q || search.statCd);
  const canRecover =
    hasOverrun &&
    taskListQuery.isSuccess &&
    taskListQuery.fetchStatus === 'idle' &&
    !taskListQuery.isStale &&
    !taskListQuery.isPlaceholderData &&
    taskMetaObj.page === appliedPage &&
    taskMetaObj.q === (search.q ?? '') &&
    taskMetaObj.statCd === (search.statCd ?? '');

  /* 3. UI·폼 ====================================================================================================================== */
  const [expandedTaskList, updateExpandedTaskList] = useImmer<TaskExpansionItem[]>([]);
  const [taskDialogState, updateTaskDialogState] = useImmer<TaskDialogState>({});
  const [toastMessage, setToastMessage] = useState<string>();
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
      statCd: search.statCd ?? '',
      pageSize: String(appliedPageSize),
    },
    validators: { onSubmit: taskFilterValidation },
    onSubmitInvalid: ({ formApi }) => {
      const keywordIssue = firstFieldError(formApi.getFieldMeta('keyword')?.errors ?? []);
      if (!validate(keywordIssue === undefined, keywordIssue, keywordRef)) return;
      const statusIssue = firstFieldError(formApi.getFieldMeta('statCd')?.errors ?? []);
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
        statCd: filterValues.statCd || undefined,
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
   * @param dataNo - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleToggleDetails = (dataNo: number): void => {
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.dataNo === dataNo);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
      else expandedDraft.push({ dataNo });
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
      dialogDraft.dataNo = undefined;
    });
  };

  /**
   * @description 지정한 업무의 수정 대화상자 열기
   * @param dataNo - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenUpdate = (dataNo: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'update';
      dialogDraft.dataNo = dataNo;
    });
  };

  /**
   * @description 지정한 업무의 삭제 확인 대화상자 열기
   * @param dataNo - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDelete = (dataNo: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'delete';
      dialogDraft.dataNo = dataNo;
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
      dialogDraft.dataNo = undefined;
    });
  };

  /**
   * @description 생성·수정 확정 뒤 대화상자 종료와 현재 및 나머지 검색 키 갱신
   * @param dataNo - 저장된 업무 식별자
   * @param isNew - 신규 생성 여부
   * @returns 없음
   * @throws 없음
   */
  const handleSavedTask = (dataNo: number, isNew: boolean): void => {
    handleCloseDialog();
    setToastMessage(isNew ? '업무를 등록했습니다.' : '업무를 수정했습니다.');
    void refreshTaskQueries(context, dataNo);
  };

  /**
   * @description 삭제된 행을 모든 목록에서 먼저 제외하고 건수와 페이지는 서버에서 다시 확정
   * @param dataNo - 더 이상 접근할 수 없는 업무 식별자
   * @param message - 삭제 결과 안내
   * @returns 없음
   * @throws 없음
   */
  const handleRemovedTask = (dataNo: number, message: string): void => {
    removedTaskFocusRef.current = dataNo;
    updateTaskDialogState((dialogDraft) => {
      if (dialogDraft.dataNo === dataNo) return {};
    });
    setToastMessage(message);
    context.queryClient.setQueriesData<typeof taskListQuery.data>({ queryKey: queryKey(LIST_TASKS) }, (previous) => {
      if (!previous?.result.dataTemplateList.some((task) => task.dataNo === dataNo)) return undefined;
      const dataTemplateList = previous.result.dataTemplateList.filter((task) => task.dataNo !== dataNo);
      return { ...previous, count: dataTemplateList.length, result: { ...previous.result, dataTemplateList } };
    });
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.dataNo === dataNo);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
    });
    void refreshTaskQueries(context);
    context.queryClient.removeQueries({
      queryKey: queryKey(GET_TASK, { path: { dataNo } }),
      exact: true,
    });
  };

  /**
   * @description 삭제가 확정된 ID 및 목록 조회 무효화
   * @param dataNo - 삭제할 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleDeleteTask = async (dataNo: number): Promise<void> => {
    try {
      await deleteTaskMutation.mutateAsync({ path: { dataNo } });
    } catch (deleteError) {
      const deleteIssue = extractApiError(deleteError);
      if (deleteIssue.code === 'DASH_404_NOT_FOUND') {
        handleRemovedTask(dataNo, deleteIssue.message);
        return;
      }
      if (!deleteIssue.isTransportError && !deleteIssue.isCanceled) setToastMessage(deleteIssue.message);
      return;
    }
    handleRemovedTask(dataNo, '업무를 삭제했습니다.');
  };

  /**
   * @description 확인 대화상자의 삭제 대상 확정
   * @returns 없음
   * @throws 없음
   */
  const handleConfirmDelete = (): void => {
    if (taskDialogState.kind !== 'delete' || taskDialogState.dataNo === undefined) return;
    void handleDeleteTask(taskDialogState.dataNo);
  };

  /**
   * @description 빈 검색의 적용 조건과 입력 초안을 지우고 적용된 페이지 크기로 첫 페이지 조회
   * @returns 없음
   * @throws 없음
   */
  const handleClearFilters = (): void => {
    filterForm.reset({ keyword: '', statCd: '', pageSize: String(appliedPageSize) });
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
      statCd: search.statCd,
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
    setToastMessage(undefined);
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 삭제된 행과 해당 대화상자가 모두 사라진 뒤, 초점이 유실된 경우에만 복구 */
  useEffect(() => {
    const dataNo = removedTaskFocusRef.current;
    if (dataNo === undefined || taskDialogState.dataNo === dataNo) return;
    if (taskListResult?.dataTemplateList.some((task) => task.dataNo === dataNo)) return;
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
        query: { q: search.q, statCd: search.statCd, page: totalPages, size: search.pageSize },
      }),
      exact: true,
      refetchType: 'none',
    });
    void onSearch({ q: search.q, statCd: search.statCd, page: totalPages, pageSize: search.pageSize }, true);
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
      <Toast message={toastMessage} returnFocusRef={newTaskButtonRef} position="inline" onClose={handleCloseToast} />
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
          <filterForm.AppField name="statCd">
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
        {reselect ? (
          <Alert>이전 링크의 검색 조건은 사용할 수 없습니다. 조건을 다시 선택해 필터를 적용해 주세요.</Alert>
        ) : null}
        {!reselect && (taskListQuery.isPending || (hasOverrun && !taskListQuery.isError)) ? (
          <div className="grid gap-3">
            <p role="status" className="text-sm text-muted">
              업무 목록을 불러오는 중입니다.
            </p>
            <Skeleton />
            <Skeleton />
          </div>
        ) : null}
        {!reselect && taskListQuery.isError ? (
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
              {search.statCd ? <span>상태: {taskStatusLabelMap[search.statCd]}</span> : null}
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
                const isExpanded = expandedTaskList.some((entry) => entry.dataNo === taskRow.dataNo);
                const detailsId = `task-details-${taskRow.dataNo}`;
                return (
                  <li
                    key={taskRow.dataNo}
                    className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 py-3 tablet:py-2.5 ${TASK_ROW_CLASS_NAME}`}
                  >
                    <Button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      tone="link"
                      size="sm"
                      onClick={() => handleToggleDetails(taskRow.dataNo)}
                      className="min-w-0 text-left wrap-anywhere break-keep underline-offset-[0.25rem] before:size-2 before:shrink-0 before:-rotate-45 before:border-r before:border-b hover:underline aria-expanded:before:rotate-45"
                    >
                      {taskRow.dataNm}
                    </Button>
                    <span>
                      <Badge tone={taskStatusToneMap[taskRow.statCd]}>{taskStatusLabelMap[taskRow.statCd]}</Badge>
                    </span>
                    <span className="min-w-0 text-sm tabular-nums wrap-anywhere tablet:text-right">
                      <span className="sr-only">금액: </span>
                      {taskAmountFormat.format(taskRow.amt)}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        aria-label={`${taskRow.dataNm} 수정`}
                        tone="secondary"
                        size="sm"
                        disabled={deleteTaskMutation.isPending}
                        onClick={() => handleOpenUpdate(taskRow.dataNo)}
                      >
                        수정
                      </Button>
                      <Button
                        type="button"
                        aria-label={`${taskRow.dataNm} 삭제`}
                        tone="secondary"
                        size="sm"
                        disabled={deleteTaskMutation.isPending}
                        onClick={() => handleOpenDelete(taskRow.dataNo)}
                      >
                        삭제
                      </Button>
                    </div>
                    <div
                      id={detailsId}
                      hidden={!isExpanded}
                      className="col-span-full min-w-0 rounded-md bg-surface-subtle p-4"
                    >
                      {isExpanded ? <TaskDetails dataNo={taskRow.dataNo} onMissing={handleRemovedTask} /> : null}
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
      {taskDialogState.kind === 'update' && taskDialogState.dataNo !== undefined ? (
        <TaskUpdateEditor
          dataNo={taskDialogState.dataNo}
          onClose={handleCloseDialog}
          onMissing={handleRemovedTask}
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
