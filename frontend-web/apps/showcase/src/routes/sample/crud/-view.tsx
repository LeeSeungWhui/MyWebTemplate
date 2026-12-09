/**
 * 파일명: src/routes/sample/crud/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 업무 CRUD Showcase 화면
 */

import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/Card';
import { Confirm } from '@myweb/ui/Confirm';
import { Input } from '@myweb/ui/Input';
import { Pagination } from '@myweb/ui/Pagination';
import { Select } from '@myweb/ui/Select';
import { getRouteApi } from '@tanstack/react-router';
import { DemoPage } from '../../../components/DemoPage';
import { EasyTable, type TableColumn } from '../../../components/EasyTable';
import { type WorkItem, workItems, workStatus, workStatusTone } from '../../../fixtures/workItems';
import { useEasyListRef } from '../../../lib/easy/useEasyListRef';
import { useEasyObjRef } from '../../../lib/easy/useEasyObjRef';

const pageSize = 3;
const filters = [{ label: '전체', value: '' }, ...workStatus];
const routeApi = getRouteApi('/sample/crud/');

/** @description 업무 CRUD 정적 데모 및 상호작용 화면 */
function CrudView() {
  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({
    keyword: undefined as string | undefined,
    editId: '',
    deleteId: '',
    title: '',
    status: '대기' as WorkItem['status'],
    error: '',
  }));
  const uiObj = uiRef.current;
  const [item, itemRef] = useEasyListRef(() => workItems.map((row) => ({ ...row })));
  const itemList = itemRef.current;

  /* 4. 커스텀 훅 ==== */
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const keyword = search.keyword?.trim().toLowerCase() ?? '';
  const filtered = item.filter(
    (row) =>
      (!search.status || row.status === search.status) && row.title.toLowerCase().includes(keyword),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(search.page ?? 1, totalPages);
  const displayed = filtered.slice((page - 1) * pageSize, page * pageSize);

  /* 5. 함수 ==== */
  /** @description 업무 편집 또는 새 업무 입력의 초기값 준비 */
  function edit(row?: WorkItem): void {
    uiObj.editId = row?.id ?? '';
    uiObj.title = row?.title ?? '';
    uiObj.status = row?.status ?? '대기';
    uiObj.error = '';
  }

  /** @description 검증된 제목과 상태를 안정 ID에 반영 */
  function save(): void {
    const title = uiObj.title.trim();
    if (!title) {
      uiObj.error = '업무 제목을 입력해 주세요.';
      document.getElementById('task-title')?.focus();
      return;
    }
    const row = itemList.find((entry) => entry.id === uiObj.editId);
    if (row) {
      row.title = title;
      row.status = uiObj.status;
    } else {
      itemList.unshift({ id: crypto.randomUUID(), title, status: uiObj.status });
    }
    uiObj.keyword = undefined;
    void navigate({ search: {}, replace: true });
    edit();
    document.getElementById('task-title')?.focus();
  }

  /** @description 확인한 업무 ID의 목록 제거 */
  function remove(id: string): void {
    const index = itemList.findIndex((entry) => entry.id === id);
    if (index >= 0) itemList.splice(index, 1);
    if (uiObj.editId === id) edit();
    uiObj.deleteId = '';
  }

  const columns: TableColumn<WorkItem>[] = [
    { id: 'title', label: '제목', cell: (row) => row.title },
    {
      id: 'status',
      label: '상태',
      cell: (row) => <Badge tone={workStatusTone[row.status]}>{row.status}</Badge>,
    },
    {
      id: 'actions',
      label: '작업',
      align: 'end',
      cell: (row) => (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            tone="secondary"
            size="sm"
            aria-label={`${row.title} 수정`}
            onClick={() => {
              edit(row);
              document.getElementById('task-title')?.focus();
            }}
          >
            수정
          </Button>
          <Button
            type="button"
            tone="secondary"
            size="sm"
            aria-label={`${row.title} 삭제`}
            onClick={() => {
              uiObj.deleteId = row.id;
            }}
          >
            삭제
          </Button>
        </div>
      ),
    },
  ];

  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 02 · 레코드"
      title="업무 CRUD"
      description="검색·필터와 업무 추가·수정·삭제를 시험해 보세요. 이 페이지를 새로고침하면 예제 업무가 복원됩니다."
    >
      <div className="grid min-w-0 items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-label="업무 편집"
          className={`grid min-w-0 gap-3 p-5 desktop:col-start-2 desktop:row-start-1 ${surfaceClassName}`}
        >
          <h2 className="text-base font-semibold">업무 편집</h2>
          <Input
            id="task-title"
            label="업무 제목"
            value={ui.title}
            maxLength={100}
            error={ui.error}
            onValueChange={(value) => {
              uiObj.title = value;
              uiObj.error = '';
            }}
          />
          <Select
            id="task-status"
            label="업무 상태"
            options={workStatus}
            value={ui.status}
            onValueChange={(value) => {
              const status = workStatus.find((option) => option.value === value);
              if (status) uiObj.status = status.value;
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={save}>
              {ui.editId ? '업무 저장' : '업무 추가'}
            </Button>
            {ui.editId && (
              <Button type="button" tone="secondary" onClick={() => edit()}>
                편집 취소
              </Button>
            )}
          </div>
        </section>
        <div className="grid min-w-0 gap-3 desktop:col-start-1 desktop:row-start-1">
          <div className="grid gap-3 tablet:grid-cols-2">
            <Input
              id="task-search"
              label="업무 검색"
              type="search"
              maxLength={100}
              value={ui.keyword ?? search.keyword ?? ''}
              onValueChange={(value) => {
                uiObj.keyword = value;
                void navigate({
                  search: (previous) => ({ ...previous, keyword: value, page: 1 }),
                  replace: true,
                });
              }}
            />
            <Select
              id="task-filter"
              label="상태 필터"
              options={filters}
              value={search.status ?? ''}
              onValueChange={(value) => {
                if (value === '' || value === '대기' || value === '진행' || value === '완료') {
                  void navigate({
                    search: (previous) => ({ ...previous, status: value, page: 1 }),
                  });
                }
              }}
            />
          </div>
          <EasyTable caption="데모 업무" columns={columns} rows={displayed} />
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
        open={Boolean(ui.deleteId)}
        title="업무 삭제"
        message="이 데모 업무를 목록에서 지울까요?"
        confirmLabel="삭제 확인"
        onClose={() => {
          uiObj.deleteId = '';
        }}
        onConfirm={() => remove(ui.deleteId)}
      />
    </DemoPage>
  );
}

export { CrudView };
