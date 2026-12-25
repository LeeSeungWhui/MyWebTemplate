/**
 * 파일명: src/routes/sample/crud/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 업무 CRUD Showcase 화면
 */

import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Confirm } from '@myweb/ui/Confirm';
import { firstFieldError, focusInvalidField, submitAppForm, useValidation } from '@myweb/ui/form';
import { Pagination } from '@myweb/ui/Pagination';
import type { SelectOption } from '@myweb/ui/Select';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { useSelector } from '@tanstack/react-form';
import { getRouteApi } from '@tanstack/react-router';
import type { JSX } from 'react';
import { useRef, useState } from 'react';
import { useImmer } from 'use-immer';
import { DemoPage } from '../../../components/DemoPage.tsx';
import { EasyTable, type TableColumn } from '../../../components/EasyTable.tsx';
import { taskEditorValidation } from '../../../features/sample/taskEditorValidation.ts';
import { taskFilterValidation } from '../../../features/sample/taskFilterValidation.ts';
import { type WorkItem, workItemFixtureObj } from '../../../fixtures/workItems.ts';
import { useAppForm } from '../../../lib/form/useAppForm.ts';

const PAGE_SIZE = 3;
const TASK_EDITOR_FORM_ID = 'task-editor-form';
const TASK_FILTER_FORM_ID = 'task-filter-form';
const FILTER_OPTION_LIST: readonly SelectOption[] = [
  { label: '전체', value: '' },
  ...workItemFixtureObj.workStatusList,
];

/** 업무 편집 폼 값 계약 */
interface TaskEditorValues {
  /** 편집 중인 업무 식별자 */
  id: string;
  /** 업무 제목 */
  title: string;
  /** 업무 상태 */
  status: WorkItem['status'];
}

/** 업무 검색 폼 값 계약 */
interface TaskFilterValues {
  /** 검색 키워드 */
  keyword: string;
  /** 상태 필터 */
  status: '' | WorkItem['status'];
}

const INITIAL_EDITOR_VALUES: TaskEditorValues = { id: '', title: '', status: '대기' };

const routeApi = getRouteApi('/sample/crud/');

/**
 * @description 업무 CRUD 정적 데모 및 상호작용 화면
 * @returns 검색·편집·삭제가 가능한 업무 목록 화면
 * @throws 없음
 */
const CrudView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [workItemList, updateWorkItemList] = useImmer<WorkItem[]>(
    workItemFixtureObj.workItemList.map((row) => ({ ...row })),
  );
  const [deleteId, setDeleteId] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const validateFilter = useValidation(TASK_FILTER_FORM_ID);
  const filterForm = useAppForm({
    formId: TASK_FILTER_FORM_ID,
    defaultValues: { keyword: search.keyword ?? '', status: search.status ?? '' } satisfies TaskFilterValues,
    validators: { onSubmit: taskFilterValidation },
    /** @description 첫 오류 필드로 포커스 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const keywordIssue = firstFieldError(formApi.getFieldMeta('keyword')?.errors ?? []);
      if (!validateFilter(keywordIssue === undefined, keywordIssue)) return;
      const statusIssue = firstFieldError(formApi.getFieldMeta('status')?.errors ?? []);
      if (!validateFilter(statusIssue === undefined, statusIssue)) return;
      focusInvalidField(TASK_FILTER_FORM_ID);
    },
    /** @description 검증한 검색 조건으로 URL 상태 갱신 */
    onSubmit: ({ value }) => {
      const parsedValue = taskFilterValidation.parse(value);
      void navigate({
        search: {
          keyword: parsedValue.keyword || undefined,
          status: parsedValue.status || undefined,
          page: 1,
        },
        replace: true,
      });
    },
  });
  const statusRef = useRef<HTMLSelectElement>(null);
  const validateEditor = useValidation(TASK_EDITOR_FORM_ID);
  const editorForm = useAppForm({
    formId: TASK_EDITOR_FORM_ID,
    defaultValues: INITIAL_EDITOR_VALUES,
    validators: { onSubmit: taskEditorValidation },
    /** @description 첫 오류 필드로 포커스 이동 */
    onSubmitInvalid: ({ formApi }) => {
      const titleIssue = firstFieldError(formApi.getFieldMeta('title')?.errors ?? []);
      if (!validateEditor(titleIssue === undefined, titleIssue, titleRef)) return;
      const statusIssue = firstFieldError(formApi.getFieldMeta('status')?.errors ?? []);
      if (!validateEditor(statusIssue === undefined, statusIssue, statusRef)) return;
      focusInvalidField(TASK_EDITOR_FORM_ID);
    },
    /** @description 검증값을 안정 ID 행에 반영하고 입력·검색 조건 초기화 */
    onSubmit: ({ value, formApi }) => {
      const parsedValue = taskEditorValidation.parse(value);
      if (parsedValue.id) {
        updateWorkItemList((draft) => {
          const row = draft.find((entry) => entry.id === parsedValue.id);
          if (row) {
            row.title = parsedValue.title;
            row.status = parsedValue.status;
          }
        });
      } else {
        updateWorkItemList((draft) => {
          draft.unshift({ id: crypto.randomUUID(), title: parsedValue.title, status: parsedValue.status });
        });
      }
      formApi.setFieldValue('id', '');
      formApi.setFieldValue('title', '');
      formApi.setFieldValue('status', '대기');
      filterForm.setFieldValue('keyword', '');
      filterForm.setFieldValue('status', '');
      void navigate({ search: {}, replace: true });
      titleRef.current?.focus();
    },
  });
  const editingId = useSelector(editorForm.store, (formState) => formState.values.id);
  const keyword = search.keyword?.trim().toLowerCase() ?? '';
  const filteredList = workItemList.filter(
    (row) => (!search.status || row.status === search.status) && row.title.toLowerCase().includes(keyword),
  );
  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const page = Math.min(search.page ?? 1, totalPages);
  const displayedList = filteredList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 업무 편집 또는 새 업무 입력의 초기값 준비
   * @param row - 편집할 업무, 없으면 새 업무
   * @returns 없음
   * @throws 없음
   */
  const handleEdit = (row?: WorkItem): void => {
    editorForm.setFieldValue('id', row?.id ?? '');
    editorForm.setFieldValue('title', row?.title ?? '');
    editorForm.setFieldValue('status', row?.status ?? '대기');
    titleRef.current?.focus();
  };

  /**
   * @description 확인 대화상자에 삭제할 업무 식별자 기록
   * @param id - 삭제할 업무 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleRequestDelete = (id: string): void => {
    setDeleteId(id);
  };

  /**
   * @description 확인한 업무 ID의 목록 제거와 편집 상태 초기화
   * @returns 없음
   * @throws 없음
   */
  const handleConfirmDelete = (): void => {
    updateWorkItemList((draft) => {
      const rowIndex = draft.findIndex((entry) => entry.id === deleteId);
      if (rowIndex >= 0) draft.splice(rowIndex, 1);
    });
    if (editorForm.state.values.id === deleteId) {
      editorForm.setFieldValue('id', '');
      editorForm.setFieldValue('title', '');
      editorForm.setFieldValue('status', '대기');
    }
    setDeleteId('');
  };

  const tableColumnList: readonly TableColumn<WorkItem>[] = [
    { id: 'title', label: '제목', cell: (row) => row.title },
    {
      id: 'status',
      label: '상태',
      cell: (row) => <Badge tone={workItemFixtureObj.workStatusToneMap[row.status]}>{row.status}</Badge>,
    },
    {
      id: 'actions',
      label: '작업',
      align: 'end',
      cell: (row) => (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            aria-label={`${row.title} 수정`}
            size="sm"
            tone="secondary"
            onClick={() => handleEdit(row)}
          >
            수정
          </Button>
          <Button
            type="button"
            aria-label={`${row.title} 삭제`}
            size="sm"
            tone="secondary"
            onClick={() => handleRequestDelete(row.id)}
          >
            삭제
          </Button>
        </div>
      ),
    },
  ];

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage
      label="샘플 02 · 레코드"
      title="업무 CRUD"
      description="검색·필터와 업무 추가·수정·삭제를 시험해 보세요. 이 페이지를 새로고침하면 예제 업무가 복원됩니다."
    >
      <div className="grid min-w-0 items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_22.5rem]">
        <section
          aria-label="업무 편집"
          className={`grid min-w-0 gap-3 p-5 desktop:col-start-2 desktop:row-start-1 ${surfaceClassName}`}
        >
          <h2 className="text-base font-semibold">업무 편집</h2>
          <editorForm.AppForm>
            <form
              id={TASK_EDITOR_FORM_ID}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (editorForm.state.isSubmitting) return;
                void submitAppForm(editorForm);
              }}
              className="grid gap-3"
            >
              <editorForm.AppField name="title">
                {(field) => <field.Input id="task-title" ref={titleRef} label="업무 제목" maxLength={100} />}
              </editorForm.AppField>
              <editorForm.AppField name="status">
                {(field) => (
                  <field.Select
                    id="task-status"
                    ref={statusRef}
                    label="업무 상태"
                    options={workItemFixtureObj.workStatusList}
                  />
                )}
              </editorForm.AppField>
              <div className="flex flex-wrap gap-2">
                <editorForm.SubmitButton label={editingId ? '업무 저장' : '업무 추가'} pendingLabel="저장 중…" />
                {editingId && (
                  <Button type="button" tone="secondary" onClick={() => handleEdit()}>
                    편집 취소
                  </Button>
                )}
              </div>
            </form>
          </editorForm.AppForm>
        </section>
        <div className="grid min-w-0 gap-3 desktop:col-start-1 desktop:row-start-1">
          <filterForm.AppForm>
            <form
              id={TASK_FILTER_FORM_ID}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (filterForm.state.isSubmitting) return;
                void submitAppForm(filterForm);
              }}
              className="grid gap-3 tablet:grid-cols-2"
            >
              <filterForm.AppField name="keyword">
                {(field) => <field.Input id="task-search" type="search" label="업무 검색" maxLength={100} />}
              </filterForm.AppField>
              <filterForm.AppField name="status">
                {(field) => <field.Select id="task-filter" label="상태 필터" options={FILTER_OPTION_LIST} />}
              </filterForm.AppField>
              <div className="tablet:col-span-2">
                <filterForm.SubmitButton label="검색" pendingLabel="검색 중…" />
              </div>
            </form>
          </filterForm.AppForm>
          <EasyTable caption="데모 업무" columns={tableColumnList} rows={displayedList} />
          <Pagination
            label="업무 페이지"
            page={page}
            totalPages={totalPages}
            onPageChange={(nextPage) => {
              void navigate({ search: (previous) => ({ ...previous, page: nextPage }) });
            }}
          />
        </div>
      </div>
      <Confirm
        open={Boolean(deleteId)}
        title="업무 삭제"
        message="이 데모 업무를 목록에서 지울까요?"
        confirmLabel="삭제 확인"
        onClose={() => {
          setDeleteId('');
        }}
        onConfirm={handleConfirmDelete}
      />
    </DemoPage>
  );
};

export { CrudView };
