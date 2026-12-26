import { useCallback, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import type { Session } from '../../api/session.ts';
import { useLoad, useValidation } from '../../lib/hooks.ts';
import { Button, Choices, Copy, Field, LoadState, Notice, Page, Panel, styles } from '../../lib/ui.tsx';
import type { Drafts, Selection } from './drafts.ts';
import { TaskEditor } from './TaskEditor.tsx';
import { checkFilters, defaults, sorts, type Filters } from './taskFilters.ts';
import { TaskRow } from './TaskRow.tsx';
import { statuses } from './taskStatus.ts';

interface TasksProps {
  session: Session;
  revision: number;
  drafts: Drafts;
  writable: boolean;
  selection: Selection;
  select: (selection: Selection) => void;
  changed: () => void;
  setWriting: (pending: boolean) => void;
}

export function Tasks(props: TasksProps) {
  const { session, revision, selection, select, changed, drafts } = props;
  const [filters, setFilters] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const validate = useValidation();
  const [notice, setNotice] = useState('');
  // The task registered just now, until its detail is left in any way or an edit or deletion starts.
  const [created, setCreated] = useState<number>();
  if (created !== undefined && created !== selection) setCreated(undefined);
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const load = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const rows = await session.list(filters, signal);
        if (!signal.aborted && filters.page > rows.last) {
          setFilters((active) => (active === filters ? { ...filters, page: rows.last } : active));
        }
        return rows;
      },
      [session, filters],
    ),
    revision,
  );
  const { data, refresh } = load;
  function apply() {
    const next = validate(checkFilters(draft), '검색어를 100자 이하로 입력해 주세요.', search);
    if (next === undefined) return;
    setFilters(next);
    setNotice('');
  }
  function reset() {
    setDraft(defaults);
    setFilters({ ...defaults });
    setNotice('');
  }
  function edit(patch: Partial<Filters>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }
  const filtered = !!(filters.q || filters.taskSt);
  function open(target: Selection) {
    setNotice('');
    select(target);
  }
  if (selection !== null)
    return (
      <TaskEditor
        key={selection}
        {...props}
        selection={selection}
        created={created === selection}
        setCreated={setCreated}
        committed={(message) => {
          setNotice(message);
          refresh();
          changed();
        }}
      />
    );
  return (
    <Page>
      <View style={styles.split}>
        <Copy kind="title">내 업무</Copy>
        <Button
          primary
          label={drafts.has('new') ? '등록 이어쓰기' : '업무 등록'}
          icon="plus"
          onPress={() => open('new')}
        />
      </View>
      <Notice>{notice}</Notice>
      <Panel>
        <Field
          label="업무 검색"
          inputRef={search}
          value={draft.q}
          onChangeText={(q) => edit({ q })}
          onSubmitEditing={apply}
          placeholder="검색어 입력 · 최대 100자"
          returnKeyType="search"
        />
        <Copy kind="label">상태</Copy>
        <Choices
          options={{ '': '전체', ...statuses }}
          value={draft.taskSt}
          choose={(taskSt) => edit({ taskSt })}
        />
        <Copy kind="label">정렬</Copy>
        <Choices options={sorts} value={draft.sort} choose={(sort) => edit({ sort })} />
        <View style={styles.split}>
          <Choices
            options={{ '5': '5개씩', '20': '20개씩' }}
            value={draft.size === 5 ? '5' : '20'}
            choose={(size) => edit({ size: Number(size) })}
          />
          <View style={styles.row}>
            <Button label="초기화" onPress={reset} />
            <Button primary label="검색 적용" icon="search" onPress={apply} />
          </View>
        </View>
      </Panel>
      <View style={styles.split}>
        <Copy kind="heading">{data ? `총 ${data.listMetaObj.totalCount}건` : '검색 결과'}</Copy>
        <Button compact label="새로고침" disabled={load.pending} onPress={refresh} />
      </View>
      <Copy tone="muted">
        {[
          filters.q,
          filters.taskSt ? statuses[filters.taskSt] : '전체',
          sorts[filters.sort],
          `${filters.size}개씩`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Copy>
      <LoadState load={load} />
      {data && filters.page <= data.last && (
        <>
          {data.taskList.length ? (
            <Panel>
              {data.taskList.map((item) => (
                <TaskRow key={item.taskId} item={item} open={() => open(item.taskId)} />
              ))}
            </Panel>
          ) : (
            !load.error &&
            !load.pending && (
              <Panel>
                <Copy>{filtered ? '조건에 맞는 업무가 없습니다.' : '아직 등록한 업무가 없습니다.'}</Copy>
                <Button
                  label={filtered ? '필터 초기화' : '첫 업무 등록'}
                  onPress={filtered ? reset : () => open('new')}
                />
              </Panel>
            )
          )}
          <View style={styles.split}>
            <Button
              label="이전"
              disabled={load.pending || filters.page <= 1}
              onPress={() => setFilters({ ...filters, page: filters.page - 1 })}
            />
            <Copy>
              {filters.page} / {data.last}쪽
            </Copy>
            <Button
              label="다음"
              disabled={load.pending || filters.page >= data.last}
              onPress={() => setFilters({ ...filters, page: filters.page + 1 })}
            />
          </View>
        </>
      )}
    </Page>
  );
}
