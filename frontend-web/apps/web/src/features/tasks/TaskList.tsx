/**
 * 파일명: src/features/tasks/TaskList.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 조회 상태·요약·행·쪽 이동
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Empty } from '@myweb/ui/Empty';
import { Pagination } from '@myweb/ui/Pagination';
import { Skeleton } from '@myweb/ui/Skeleton';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import type { JSX } from 'react';
import { useImmer } from 'use-immer';
import type { TaskList as TaskListPayload } from './acceptTasks.ts';
import { getLastPage } from './getLastPage.ts';
import { TaskRow } from './TaskRow.tsx';
import { taskRowClassName } from './taskRowClassName.ts';
import { taskStatusLabelMap } from './taskStatusLabelMap.ts';
import type { TaskFilterValues } from './useFilterForm.ts';

/** 업무 목록 계약 */
interface TaskListProps {
  /** 표시할 쪽. 불러오는 중이거나 이동할 쪽이면 없음 */
  taskPage?: TaskListPayload['result'];
  /** 현재 쪽 번호 */
  page: number;
  /** 적용된 필터 */
  filters: TaskFilterValues;
  /** 조회 실패 여부 */
  isFailed: boolean;
  /** 조회 진행 여부 */
  isFetching: boolean;
  /** 삭제 요청 처리 중 여부 */
  isDeleting: boolean;
  /** 수정 창이 열린 업무 식별자 */
  editingTaskId?: number;
  /** 실패한 조회 재요청 */
  onRetry: () => void;
  /** 적용된 필터 해제 */
  onClearFilters: () => void;
  /** 쪽 이동 */
  onPageChange: (page: number) => void;
  /** 수정 창 열기 */
  onEdit: (taskId: number) => void;
  /** 삭제 확인창 열기 */
  onDelete: (taskId: number) => void;
  /** 상세 조회 중 삭제된 업무와 서버 안내 전달 */
  onMissing: (taskId: number, message: string) => void;
}

/**
 * @description 불러오는 중·실패·빈 목록·행 가운데 현재 상태 하나를 표시
 * @param props - 조회 결과와 목록 동작
 * @returns 검색 결과 영역
 * @throws 없음
 */
const TaskList = ({
  taskPage,
  page,
  filters,
  isFailed,
  isFetching,
  isDeleting,
  editingTaskId,
  onRetry,
  onClearFilters,
  onPageChange,
  onEdit,
  onDelete,
  onMissing,
}: TaskListProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const hasFilters = Boolean(filters.q || filters.taskSt);
  const lastPage = taskPage ? getLastPage(taskPage.listMetaObj) : 1;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [expandedIdList, updateExpandedIdList] = useImmer<number[]>([]);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 목록 순서가 아닌 안정 업무 ID로 상세 열림 상태 전환
   * @param taskId - 대상 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleToggle = (taskId: number): void => {
    updateExpandedIdList((expandedDraft) => {
      const expandedIndex = expandedDraft.indexOf(taskId);
      if (expandedIndex >= 0) expandedDraft.splice(expandedIndex, 1);
      else expandedDraft.push(taskId);
    });
  };

  /**
   * @description 삭제된 업무의 상세를 접고 알림. 목록에 남아 있어도 상세를 되풀이해 조회하지 않음
   * @param taskId - 더 이상 접근할 수 없는 업무 식별자
   * @param message - 서버 오류 안내
   * @returns 없음
   * @throws 없음
   */
  const handleMissing = (taskId: number, message: string): void => {
    updateExpandedIdList((expandedDraft) => expandedDraft.filter((expandedId) => expandedId !== taskId));
    onMissing(taskId, message);
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  if (isFailed)
    return (
      <section aria-label="검색 결과" className="space-y-3">
        <Alert tone="error">업무 목록을 불러오지 못했습니다.</Alert>
        <Button type="button" tone="secondary" loading={isFetching} onClick={onRetry}>
          다시 시도
        </Button>
      </section>
    );
  if (!taskPage)
    return (
      <section aria-label="검색 결과" className="grid gap-3">
        <p role="status" className="text-sm text-muted">
          업무 목록을 불러오는 중입니다.
        </p>
        <Skeleton />
        <Skeleton />
      </section>
    );
  return (
    <section aria-label="검색 결과" className="space-y-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <strong className="font-semibold text-content tabular-nums">업무 {taskPage.listMetaObj.totalCount}건</strong>
          {filters.q ? <span className="max-w-full wrap-anywhere">검색어: {filters.q}</span> : null}
          {filters.taskSt ? <span>상태: {taskStatusLabelMap[filters.taskSt]}</span> : null}
          {isFetching ? <span>새로고침 중…</span> : null}
        </p>
        {hasFilters ? (
          <Button type="button" tone="secondary" size="sm" onClick={onClearFilters}>
            필터 초기화
          </Button>
        ) : null}
      </div>
      {!isFetching && taskPage.taskList.length === 0 ? (
        <Empty
          title={hasFilters ? '조건에 맞는 업무가 없습니다.' : '등록된 업무가 없습니다.'}
          description={
            hasFilters ? '검색어를 바꾸거나 필터를 초기화해 보세요.' : '업무 추가를 눌러 첫 업무를 등록해 보세요.'
          }
        />
      ) : null}
      {taskPage.taskList.length > 0 ? (
        <div className={surfaceClassName}>
          <div
            aria-hidden="true"
            className={`hidden rounded-t-lg border-b border-line bg-surface-subtle py-2 text-xs font-semibold text-muted tablet:grid ${taskRowClassName}`}
          >
            <span>업무명</span>
            <span>상태</span>
            <span className="text-right">금액</span>
            <span className="text-right">관리</span>
          </div>
          <ul aria-busy={isFetching} className="divide-y divide-line">
            {taskPage.taskList.map((task) => (
              <TaskRow
                key={task.taskId}
                task={task}
                isExpanded={expandedIdList.includes(task.taskId)}
                isEditing={editingTaskId === task.taskId}
                isLocked={isDeleting}
                onToggle={handleToggle}
                onEdit={onEdit}
                onDelete={onDelete}
                onMissing={handleMissing}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {lastPage > 1 ? <Pagination page={page} totalPages={lastPage} onPageChange={onPageChange} /> : null}
    </section>
  );
};

export type { TaskListProps };
export { TaskList };
