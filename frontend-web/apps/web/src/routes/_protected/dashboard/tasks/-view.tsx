/**
 * 파일명: src/routes/_protected/dashboard/tasks/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 업무 조회, URL 필터 및 조합 중 입력을 보존하는 보호 화면
 */

import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/Card';
import { Confirm } from '@myweb/ui/Confirm';
import { Empty } from '@myweb/ui/Empty';
import { Input } from '@myweb/ui/Input';
import { Pagination } from '@myweb/ui/Pagination';
import { Select } from '@myweb/ui/Select';
import { Toast } from '@myweb/ui/Toast';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { TaskDetails } from '../../../../features/tasks/TaskDetails';
import { TaskEditor, TaskUpdateEditor } from '../../../../features/tasks/TaskEditor';
import { refreshTaskQueries } from '../../../../features/tasks/taskQueries';
import {
  taskStatusLabels,
  taskStatusOptions,
  taskStatusSchema,
  taskStatusTones,
} from '../../../../features/tasks/taskStatus';
import type { ApiRouteContext } from '../../../../lib/api/client';
import {
  deleteDataTemplateApiV1DashboardDataIdDeleteMutation,
  getDataTemplateDetailApiV1DashboardDataIdGetQueryKey,
} from '../../../../lib/api/generated/@tanstack/react-query.gen';
import { bind } from '../../../../lib/easy/bind';
import { useEasyListRef } from '../../../../lib/easy/useEasyListRef';
import { useEasyObjRef } from '../../../../lib/easy/useEasyObjRef';
import { type TaskSearch, taskListOptions } from './-loader';

/* 1. 상수 ==== */
const filterStatusOptions = [{ value: '', label: '전체 상태' }, ...taskStatusOptions];
const pageSizeOptions = [1, 5, 10, 20, 50].map((value) => ({
  value: String(value),
  label: `${value}개`,
}));

type TaskExpansion = { id: number };
type TaskDialog =
  | { kind: 'create' }
  | { kind: 'update'; id: number }
  | { kind: 'delete'; id: number };
type TasksViewProps = {
  context: ApiRouteContext;
  search: TaskSearch;
  onSearch: (search: TaskSearch) => Promise<void>;
};

/** @description 실제 업무 CRUD와 URL에 적용되는 검색 및 페이지 이동 화면 */
function TasksView({ context, search, onSearch }: TasksViewProps) {
  /* 2. 서버 데이터 ==== */
  const client = context.apiClient;
  const { data } = useSuspenseQuery(taskListOptions(client, search));
  const { dataTemplateList, listMetaObj } = data.result;
  const deleteMutation = useMutation(
    deleteDataTemplateApiV1DashboardDataIdDeleteMutation({ client }),
  );

  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({
    keyword: search.q ?? '',
    status: search.status ?? '',
    pageSize: String(listMetaObj.size),
    dialog: undefined as TaskDialog | undefined,
    toast: undefined as string | undefined,
  }));
  const uiObj = uiRef.current;
  const [task, taskRef] = useEasyListRef<TaskExpansion>(() => []);
  const taskList = taskRef.current;
  const keywordField = bind(ui, () => uiRef, 'keyword');
  const statusField = bind(ui, () => uiRef, 'status');
  const pageSizeField = bind(ui, () => uiRef, 'pageSize');

  /* 4. 커스텀 훅 ==== */
  const totalPages = Math.max(1, Math.ceil(listMetaObj.totalCount / listMetaObj.size));
  const pageSizeChoices = pageSizeOptions.some(({ value }) => value === ui.pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, { value: ui.pageSize, label: `${ui.pageSize}개` }];

  /* 5. 함수 ==== */
  /** @description 입력 초안을 검색 URL에 적용하고 첫 페이지로 이동 */
  function applyFilter(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const status = taskStatusSchema.safeParse(uiObj.status);
    void onSearch({
      q: uiObj.keyword.trim() || undefined,
      status: status.data,
      page: 1,
      pageSize: Number(uiObj.pageSize),
    });
  }

  /** @description 목록 순서가 아닌 안정 업무 ID로 상세 열림 상태 전환 */
  function toggleDetails(id: number): void {
    const index = taskList.findIndex((entry) => entry.id === id);
    if (index < 0) taskList.push({ id });
    else taskList.splice(index, 1);
  }

  /** @description 오버레이 종료 뒤 호출 컨트롤로 포커스 복원 */
  function closeDialog(): void {
    uiObj.dialog = undefined;
  }

  /** @description 생성·수정 확정 후 현재 및 나머지 검색 키 갱신 */
  function savedTask(dataId: number, isNew: boolean): void {
    closeDialog();
    uiObj.toast = isNew ? '업무를 등록했습니다.' : '업무를 수정했습니다.';
    void refreshTaskQueries(context, dataId);
  }

  /** @description 삭제가 확정된 ID의 조회 무효화 및 비어 버린 마지막 페이지 복구 */
  async function deleteTask(dataId: number): Promise<void> {
    try {
      await deleteMutation.mutateAsync({ client, path: { dataId } });
    } catch {
      uiObj.toast = '업무를 삭제하지 못했습니다. 다시 시도해 주세요.';
      return;
    }
    uiObj.toast = '업무를 삭제했습니다.';
    const expandedIndex = taskList.findIndex((entry) => entry.id === dataId);
    if (expandedIndex >= 0) taskList.splice(expandedIndex, 1);
    await refreshTaskQueries(context);
    context.queryClient.removeQueries({
      queryKey: getDataTemplateDetailApiV1DashboardDataIdGetQueryKey({ client, path: { dataId } }),
      exact: true,
    });
    if (dataTemplateList.length === 1 && listMetaObj.page > 1) {
      await onSearch({ ...search, page: Math.min(listMetaObj.page - 1, totalPages) });
    }
    document.getElementById('new-task')?.focus();
  }

  /* 7. 렌더링 ==== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-6 py-8 desktop:py-12"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-accent">작업 공간</p>
          <h1 className="text-title font-semibold">업무 목록</h1>
          <p className="text-muted wrap-break-word break-keep">
            업무를 검색하고 진행 상태를 관리하세요.
          </p>
        </div>
        <Button
          id="new-task"
          type="button"
          onClick={() => {
            uiObj.dialog = { kind: 'create' };
          }}
        >
          업무 추가
        </Button>
      </div>
      <form
        className="grid items-end gap-3 border-y border-line py-4 tablet:grid-cols-2 desktop:grid-cols-[minmax(140px,1fr)_minmax(116px,auto)_minmax(84px,auto)_auto]"
        onSubmit={applyFilter}
      >
        <Input id="task-filter" label="업무 검색" maxLength={100} {...keywordField} />
        <Select
          id="task-filter-status"
          label="상태 필터"
          options={filterStatusOptions}
          {...statusField}
        />
        <Select
          id="task-filter-size"
          label="페이지당 업무"
          options={pageSizeChoices}
          {...pageSizeField}
        />
        <Button type="submit">필터 적용</Button>
      </form>
      <section aria-label="검색 결과" className="space-y-3">
        <p role="status" className="text-sm text-muted">
          업무 {listMetaObj.totalCount}건
        </p>
        {dataTemplateList.length === 0 ? (
          <Empty
            title="조건에 맞는 업무가 없습니다."
            description="필터를 변경하거나 새 업무를 추가하세요."
          />
        ) : (
          <ul className={`divide-y divide-line ${surfaceClassName}`}>
            {dataTemplateList.map((row) => {
              const isExpanded = task.some((entry) => entry.id === row.id);
              const detailsId = `task-details-${row.id}`;
              return (
                <li key={row.id} className="grid min-w-0 gap-3 p-3 tablet:px-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="min-h-9 min-w-0 flex-1 rounded-sm text-left font-semibold wrap-anywhere break-keep hover:text-accent aria-expanded:text-accent"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      onClick={() => toggleDetails(row.id)}
                    >
                      {row.title}
                    </button>
                    <Badge tone={taskStatusTones[row.status]}>{taskStatusLabels[row.status]}</Badge>
                  </div>
                  <div
                    id={detailsId}
                    hidden={!isExpanded}
                    className="rounded-md bg-surface-subtle p-3"
                  >
                    {isExpanded && <TaskDetails client={client} dataId={row.id} />}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      tone="secondary"
                      size="sm"
                      disabled={deleteMutation.isPending}
                      aria-label={`${row.title} 수정`}
                      onClick={() => {
                        uiObj.dialog = { kind: 'update', id: row.id };
                      }}
                    >
                      수정
                    </Button>
                    <Button
                      type="button"
                      tone="secondary"
                      size="sm"
                      disabled={deleteMutation.isPending}
                      aria-label={`${row.title} 삭제`}
                      onClick={() => {
                        uiObj.dialog = { kind: 'delete', id: row.id };
                      }}
                    >
                      삭제
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {(totalPages > 1 || listMetaObj.page > 1) && (
          <Pagination
            page={listMetaObj.page}
            totalPages={totalPages}
            onPageChange={(page) => void onSearch({ ...search, page: Math.min(page, totalPages) })}
          />
        )}
      </section>
      {ui.dialog?.kind === 'create' && (
        <TaskEditor client={client} onClose={closeDialog} onSaved={savedTask} />
      )}
      {ui.dialog?.kind === 'update' && (
        <TaskUpdateEditor
          client={client}
          dataId={ui.dialog.id}
          onClose={closeDialog}
          onSaved={savedTask}
        />
      )}
      <Confirm
        open={ui.dialog?.kind === 'delete'}
        title="업무 삭제"
        message="이 업무를 삭제하면 되돌릴 수 없습니다."
        tone="danger"
        confirmLabel="업무 삭제 확인"
        onClose={closeDialog}
        onConfirm={() => {
          if (ui.dialog?.kind === 'delete') void deleteTask(ui.dialog.id);
        }}
      />
      <Toast
        message={ui.toast}
        onClose={() => {
          uiObj.toast = undefined;
        }}
      />
    </main>
  );
}

export { TasksView };
