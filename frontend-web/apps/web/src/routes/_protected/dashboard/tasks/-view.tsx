/**
 * 파일명: src/routes/_protected/dashboard/tasks/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 목록 조회와 필터·대화상자·처리 안내의 조합
 */

import { Button } from '@myweb/ui/Button';
import { Toast } from '@myweb/ui/Toast';
import { Navigate } from '@tanstack/react-router';
import { type JSX, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useImmer } from 'use-immer';
import * as Api from '../../../../api/index.ts';
import { getLastPage } from '../../../../features/tasks/getLastPage.ts';
import { TaskDialogs } from '../../../../features/tasks/TaskDialogs.tsx';
import { TaskFilters } from '../../../../features/tasks/TaskFilters.tsx';
import { TaskList } from '../../../../features/tasks/TaskList.tsx';
import { DELETE_TASK, LIST_TASKS } from '../../../../features/tasks/taskOperations.ts';
import { taskQueries } from '../../../../features/tasks/taskQueries.ts';
import { type TaskFilterValues, useFilterForm } from '../../../../features/tasks/useFilterForm.ts';
import { type TaskDialogState, useRemovedTaskFocus } from '../../../../features/tasks/useRemovedTaskFocus.ts';
import type { ApiRouteContext } from '../../../../lib/api/client.ts';
import { extractApiError } from '../../../../lib/api/extractApiError.ts';
import type { TaskSearch } from './-loader.ts';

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
  /** 다음 URL 검색 적용. 이동한 화면이 그려지거나 이동이 취소된 뒤 끝남 */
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
  const filterObj: TaskFilterValues = { q: search.q, taskSt: search.taskSt, pageSize: search.pageSize };
  const appliedPage = search.page ?? 1;

  /* 2. 서버 데이터 ================================================================================================================ */
  const taskListQuery = Api.useGet(LIST_TASKS, {
    query: { q: search.q, taskSt: search.taskSt, page: search.page, size: search.pageSize },
  });
  const deleteTaskMutation = Api.usePost(DELETE_TASK, { showLoading: false });
  const taskPage = taskListQuery.data?.result;
  const lastPage = taskPage ? getLastPage(taskPage.listMetaObj) : appliedPage;
  const hasOverrun = appliedPage > lastPage;

  /* 3. UI·폼 ====================================================================================================================== */
  const [taskDialogState, updateTaskDialogState] = useImmer<TaskDialogState>({});
  const [taskNotice, setTaskNotice] = useState<TaskNotice>();
  const newTaskButtonRef = useRef<HTMLButtonElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const { formKey, openedFilters, markSent, settleSent, reopen } = useFilterForm(filterObj);
  const markRemovedTask = useRemovedTaskFocus(taskPage?.taskList, taskDialogState, newTaskButtonRef);

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 업무 대화상자 하나만 열기
   * @param kind - 대화상자 종류
   * @param taskId - 수정·삭제 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDialog = (kind: 'create' | 'update' | 'delete', taskId?: number): void => {
    updateTaskDialogState({ kind, taskId });
  };

  /**
   * @description 열린 업무 대화상자 상태 해제
   * @returns 없음
   * @throws 없음
   */
  const handleCloseDialog = (): void => {
    updateTaskDialogState({});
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
    void taskQueries.refresh(context, taskId);
  };

  /**
   * @description 삭제된 행을 모든 목록에서 먼저 제외하고 건수와 페이지는 서버에서 다시 확정
   * @param taskId - 더 이상 접근할 수 없는 업무 식별자
   * @param notice - 목록 위에 표시할 안내. 중앙 알람이 이미 알렸으면 생략
   * @returns 없음
   * @throws 없음
   */
  const handleRemovedTask = (taskId: number, notice?: TaskNotice): void => {
    markRemovedTask(taskId);
    updateTaskDialogState((dialogDraft) => {
      if (dialogDraft.taskId === taskId) return {};
    });
    setTaskNotice(notice);
    taskQueries.removeTask(context, taskId);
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
   * @description 폼에서 제출한 필터를 첫 페이지부터 적용
   * @param nextFilters - 검증한 필터
   * @returns 없음
   * @throws 없음
   */
  const handleApplyFilters = async (nextFilters: TaskFilterValues): Promise<void> => {
    markSent(nextFilters);
    await onSearch({ ...nextFilters, page: 1 });
    settleSent();
  };

  /**
   * @description 적용 조건과 입력 초안을 지우고 적용된 페이지 크기로 첫 페이지 조회
   * @returns 없음
   * @throws 없음
   */
  const handleClearFilters = async (): Promise<void> => {
    // 초기화 버튼이 사라지므로 새로 연 검색어 입력으로 초점을 옮긴다.
    flushSync(() => reopen({ pageSize: search.pageSize }));
    document.getElementById('task-filter')?.focus();
    await onSearch({ page: 1, pageSize: search.pageSize });
    settleSent();
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-5 py-4 tablet:space-y-6 tablet:py-6 desktop:py-8"
    >
      {/* 진입할 때의 범위 초과는 로더가 옮긴다. 열린 화면은 재조회 중이거나 실패한 옛 건수로 옮기지 않는다. */}
      {hasOverrun && !taskListQuery.isStale ? (
        <Navigate to="/dashboard/tasks" search={{ ...filterObj, page: lastPage }} replace />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading font-bold desktop:text-[1.875rem] desktop:leading-10">업무 목록</h1>
        <Button id="new-task" type="button" ref={newTaskButtonRef} onClick={() => handleOpenDialog('create')}>
          업무 추가
        </Button>
      </div>
      <Toast
        message={taskNotice?.message}
        tone={taskNotice?.tone}
        returnFocusRef={newTaskButtonRef}
        position="inline"
        onClose={() => setTaskNotice(undefined)}
      />
      <TaskFilters key={formKey} filters={openedFilters} onApply={handleApplyFilters} />
      <TaskList
        taskPage={hasOverrun ? undefined : taskPage}
        page={appliedPage}
        filters={filterObj}
        isFailed={taskListQuery.isError}
        isFetching={taskListQuery.isFetching}
        isDeleting={deleteTaskMutation.isPending}
        editingTaskId={taskDialogState.kind === 'update' ? taskDialogState.taskId : undefined}
        onRetry={() => void taskListQuery.refetch()}
        onClearFilters={() => void handleClearFilters()}
        onPageChange={(page) => void onSearch({ ...filterObj, page })}
        onEdit={(taskId) => handleOpenDialog('update', taskId)}
        onDelete={(taskId) => handleOpenDialog('delete', taskId)}
        onMissing={handleMissingTask}
      />
      <TaskDialogs
        context={context}
        dialogState={taskDialogState}
        onClose={handleCloseDialog}
        onSaved={handleSavedTask}
        onMissing={handleMissingTask}
        onDelete={(taskId) => void handleDeleteTask(taskId)}
      />
    </main>
  );
};

export { TasksView };
