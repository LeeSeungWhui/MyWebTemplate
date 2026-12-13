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
import { focusInvalidField, useAppForm } from '@myweb/ui/form';
import { Pagination } from '@myweb/ui/Pagination';
import type { SelectOption } from '@myweb/ui/Select';
import { Skeleton } from '@myweb/ui/Skeleton';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Toast } from '@myweb/ui/Toast';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { useImmer } from 'use-immer';
import { TaskDetails } from '../../../../features/tasks/TaskDetails';
import { TaskEditor } from '../../../../features/tasks/TaskEditor';
import { TaskUpdateEditor } from '../../../../features/tasks/TaskUpdateEditor';
import { refreshTaskQueries } from '../../../../features/tasks/taskQueries';
import { taskStatusLabelMap } from '../../../../features/tasks/taskStatusLabelMap';
import { taskStatusOptionList } from '../../../../features/tasks/taskStatusOptionList';
import { taskStatusSchema } from '../../../../features/tasks/taskStatusSchema';
import { taskStatusToneMap } from '../../../../features/tasks/taskStatusToneMap';
import * as Api from '../../../../lib/api';
import type { ApiRouteContext } from '../../../../lib/api/client';
import { extractApiError } from '../../../../lib/api/extractApiError';
import {
  deleteDataTemplateApiV1DashboardDataIdDeletePostMutation,
  getDataTemplateDetailApiV1DashboardDataIdGetQueryKey,
  listDataTemplatesApiV1DashboardGetOptions,
} from '../../../../lib/api/generated/@tanstack/react-query.gen';
import { z } from '../../../../lib/schema';
import type { TaskSearch } from './-loader';

const TASK_FILTER_FORM_ID = 'task-filter-form';
const PAGE_SIZE_VALUE_LIST = [1, 5, 10, 20, 50];
const taskFilterSchema = z.object({
  keyword: z.string().trim().max(100, '검색어는 100자 이하로 입력해 주세요.'),
  status: z.union([z.literal(''), taskStatusSchema]),
  pageSize: z.string().regex(/^(?:[1-9]|[1-4]\d|50)$/, '페이지당 업무 수는 1 이상 50 이하로 선택해 주세요.'),
});
const filterStatusOptionList: SelectOption[] = [{ value: '', label: '전체 상태' }, ...taskStatusOptionList];
const pageSizeOptionList: SelectOption[] = PAGE_SIZE_VALUE_LIST.map((pageSizeValue) => ({
  value: String(pageSizeValue),
  label: `${pageSizeValue}개`,
}));

/** 펼친 업무 항목 */
interface TaskExpansionItem {
  /** 펼친 업무 식별자 */
  id: number;
}

/** 업무 대화상자 상태 */
interface TaskDialogState {
  /** 열린 대화상자 종류 */
  kind?: 'create' | 'update' | 'delete';
  /** 수정·삭제 대상 업무 식별자 */
  dataId?: number;
}

/** 업무 목록 화면 계약 */
interface TasksViewProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
  /** 적용된 URL 검색 상태 */
  search: TaskSearch;
  /** 다음 URL 검색 적용 */
  onSearch: (nextSearch: TaskSearch) => Promise<void>;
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
  const taskListQuery = Api.useGet(listDataTemplatesApiV1DashboardGetOptions, {
    query: { q: search.q, status: search.status, page: search.page, size: search.pageSize },
  });
  const deleteTaskMutation = Api.usePost(deleteDataTemplateApiV1DashboardDataIdDeletePostMutation, {
    silentError: true,
    showLoading: false,
  });
  const taskListResult = taskListQuery.data?.result;
  const taskItemList = taskListResult?.dataTemplateList ?? [];
  const taskMetaObj = taskListResult?.listMetaObj;
  const appliedPage = taskMetaObj?.page ?? search.page ?? 1;
  const appliedPageSize = taskMetaObj?.size ?? search.pageSize ?? 5;
  const totalPages = Math.max(1, Math.ceil((taskMetaObj?.totalCount ?? 0) / appliedPageSize));

  /* 3. UI·폼 ====================================================================================================================== */
  const [expandedTaskList, updateExpandedTaskList] = useImmer<TaskExpansionItem[]>([]);
  const [taskDialogState, updateTaskDialogState] = useImmer<TaskDialogState>({});
  const [toastMessage, setToastMessage] = useState<string>();
  const newTaskButtonRef = useRef<HTMLButtonElement>(null);
  const filterForm = useAppForm({
    defaultValues: {
      keyword: search.q ?? '',
      status: search.status ?? '',
      pageSize: String(appliedPageSize),
    },
    validators: { onSubmit: taskFilterSchema },
    onSubmitInvalid: () => focusInvalidField(TASK_FILTER_FORM_ID),
    /** @description 제출 초안을 첫 페이지 검색 URL로 적용 */
    onSubmit: async ({ value }) => {
      const filterValues = taskFilterSchema.parse(value);
      await onSearch({
        q: filterValues.keyword || undefined,
        status: filterValues.status || undefined,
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
   * @param dataId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleToggleDetails = (dataId: number): void => {
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.id === dataId);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
      else expandedDraft.push({ id: dataId });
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
      dialogDraft.dataId = undefined;
    });
  };

  /**
   * @description 지정한 업무의 수정 대화상자 열기
   * @param dataId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenUpdate = (dataId: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'update';
      dialogDraft.dataId = dataId;
    });
  };

  /**
   * @description 지정한 업무의 삭제 확인 대화상자 열기
   * @param dataId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDelete = (dataId: number): void => {
    updateTaskDialogState((dialogDraft) => {
      dialogDraft.kind = 'delete';
      dialogDraft.dataId = dataId;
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
      dialogDraft.dataId = undefined;
    });
  };

  /**
   * @description 생성·수정 확정 뒤 대화상자 종료와 현재 및 나머지 검색 키 갱신
   * @param dataId - 저장된 업무 식별자
   * @param isNew - 신규 생성 여부
   * @returns 없음
   * @throws 없음
   */
  const handleSavedTask = (dataId: number, isNew: boolean): void => {
    handleCloseDialog();
    setToastMessage(isNew ? '업무를 등록했습니다.' : '업무를 수정했습니다.');
    void refreshTaskQueries(context, dataId);
  };

  /**
   * @description 삭제가 확정된 ID의 조회 무효화 및 비어 버린 마지막 페이지 복구
   * @param dataId - 삭제할 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleDeleteTask = async (dataId: number): Promise<void> => {
    try {
      await deleteTaskMutation.mutateAsync({ path: { dataId } });
    } catch (deleteError) {
      const deleteIssue = extractApiError(deleteError);
      if (!deleteIssue.isTransportError && !deleteIssue.isCanceled) setToastMessage(deleteIssue.message);
      return;
    }
    setToastMessage('업무를 삭제했습니다.');
    updateExpandedTaskList((expandedDraft) => {
      const expandedIndex = expandedDraft.findIndex((entry) => entry.id === dataId);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
    });
    await refreshTaskQueries(context);
    context.queryClient.removeQueries({
      queryKey: getDataTemplateDetailApiV1DashboardDataIdGetQueryKey({
        client: context.apiClient,
        path: { dataId },
      }),
      exact: true,
    });
    if (taskItemList.length === 1 && appliedPage > 1) {
      await onSearch({ ...search, page: Math.min(appliedPage - 1, totalPages) });
    }
    newTaskButtonRef.current?.focus();
  };

  /**
   * @description 확인 대화상자의 삭제 대상 확정
   * @returns 없음
   * @throws 없음
   */
  const handleConfirmDelete = (): void => {
    if (taskDialogState.kind !== 'delete' || taskDialogState.dataId === undefined) return;
    void handleDeleteTask(taskDialogState.dataId);
  };

  /**
   * @description 페이지 번호만 바꿔 적용 검색 상태 유지
   * @param nextPage - 이동할 페이지 번호
   * @returns 없음
   * @throws 없음
   */
  const handlePageChange = (nextPage: number): void => {
    void onSearch({ ...search, page: Math.min(nextPage, totalPages) });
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

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main id="main-content" tabIndex={-1} className="w-full min-w-0 max-w-content space-y-6 py-8 desktop:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-accent">작업 공간</p>
          <h1 className="text-title font-semibold">업무 목록</h1>
          <p className="text-muted wrap-break-word break-keep">업무를 검색하고 진행 상태를 관리하세요.</p>
        </div>
        <Button id="new-task" type="button" ref={newTaskButtonRef} onClick={handleOpenCreate}>
          업무 추가
        </Button>
      </div>
      <filterForm.AppForm>
        <form
          id={TASK_FILTER_FORM_ID}
          noValidate
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            if (filterForm.state.isSubmitting) return;
            void filterForm.handleSubmit();
          }}
          className="grid items-end gap-3 border-y border-line py-4 tablet:grid-cols-2 desktop:grid-cols-[minmax(8.75rem,1fr)_minmax(7.25rem,auto)_minmax(5.25rem,auto)_auto]"
        >
          <filterForm.AppField name="keyword">
            {(field) => <field.Input id="task-filter" label="업무 검색" maxLength={100} />}
          </filterForm.AppField>
          <filterForm.AppField name="status">
            {(field) => <field.Select id="task-filter-status" label="상태 필터" options={filterStatusOptionList} />}
          </filterForm.AppField>
          <filterForm.AppField name="pageSize">
            {(field) => <field.Select id="task-filter-size" label="페이지당 업무" options={pageSizeChoiceList} />}
          </filterForm.AppField>
          <filterForm.SubmitButton label="필터 적용" pendingLabel="적용 중…" />
        </form>
      </filterForm.AppForm>
      <section aria-label="검색 결과" className="space-y-3">
        {taskMetaObj ? (
          <p role="status" className="text-sm text-muted">
            업무 {taskMetaObj.totalCount}건
          </p>
        ) : null}
        {taskListQuery.isPending ? <Skeleton /> : null}
        {taskListQuery.isError ? (
          <div className="space-y-3">
            <Alert tone="error">업무 목록을 불러오지 못했습니다.</Alert>
            <Button type="button" tone="secondary" onClick={handleRetry}>
              다시 시도
            </Button>
          </div>
        ) : null}
        {taskListResult && taskItemList.length === 0 ? (
          <Empty title="조건에 맞는 업무가 없습니다." description="필터를 변경하거나 새 업무를 추가하세요." />
        ) : null}
        {taskItemList.length > 0 ? (
          <ul className={`divide-y divide-line ${surfaceClassName}`}>
            {taskItemList.map((taskRow) => {
              const isExpanded = expandedTaskList.some((entry) => entry.id === taskRow.id);
              const detailsId = `task-details-${taskRow.id}`;
              return (
                <li key={taskRow.id} className="grid min-w-0 gap-3 p-3 tablet:px-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      tone="secondary"
                      size="sm"
                      onClick={() => handleToggleDetails(taskRow.id)}
                      className="min-w-0 flex-1 justify-start border-0 bg-transparent text-left font-semibold hover:bg-transparent"
                    >
                      {taskRow.title}
                    </Button>
                    <Badge tone={taskStatusToneMap[taskRow.status]}>{taskStatusLabelMap[taskRow.status]}</Badge>
                  </div>
                  <div id={detailsId} hidden={!isExpanded} className="rounded-md bg-surface-subtle p-3">
                    {isExpanded ? <TaskDetails dataId={taskRow.id} /> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      aria-label={`${taskRow.title} 수정`}
                      tone="secondary"
                      size="sm"
                      disabled={deleteTaskMutation.isPending}
                      onClick={() => handleOpenUpdate(taskRow.id)}
                    >
                      수정
                    </Button>
                    <Button
                      type="button"
                      aria-label={`${taskRow.title} 삭제`}
                      tone="secondary"
                      size="sm"
                      disabled={deleteTaskMutation.isPending}
                      onClick={() => handleOpenDelete(taskRow.id)}
                    >
                      삭제
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {totalPages > 1 || appliedPage > 1 ? (
          <Pagination page={appliedPage} totalPages={totalPages} onPageChange={handlePageChange} />
        ) : null}
      </section>
      {taskDialogState.kind === 'create' ? <TaskEditor onClose={handleCloseDialog} onSaved={handleSavedTask} /> : null}
      {taskDialogState.kind === 'update' && taskDialogState.dataId !== undefined ? (
        <TaskUpdateEditor dataId={taskDialogState.dataId} onClose={handleCloseDialog} onSaved={handleSavedTask} />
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
      <Toast message={toastMessage} onClose={handleCloseToast} />
    </main>
  );
};

export { TasksView };
