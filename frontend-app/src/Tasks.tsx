import { useCallback, useContext, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { usePreventRemove } from '@react-navigation/native';
import { useAction, useLoad, useValidation } from './hooks.ts';
import {
  Attempt,
  checkAmount,
  checkFilters,
  checkTitle,
  defaults,
  type Draft,
  type Filters,
  formatAmount,
  sorts,
  statuses,
  taskChanges,
  taskDate,
  taskDraft,
} from './model.ts';
import {
  Button,
  Choices,
  Copy,
  Feedback,
  Field,
  LoadState,
  Notice,
  Page,
  Palette,
  Panel,
  styles,
} from './ui.tsx';
import type { ScreenProps } from './Workspace.tsx';

export type Selection = number | 'new' | null;
type Open = NonNullable<Selection>;
type TaskProps = ScreenProps & {
  drafts: Drafts;
  writable: boolean;
  selection: Selection;
  select: (selection: Selection) => void;
  changed: () => void;
  setWriting: (pending: boolean) => void;
};
// `saved` is the task as it was when this draft began; later reloads must not look like edits.
type LocalDraft = { saved: Draft; fields: Draft; sent?: Partial<Draft>; attempt: Attempt };
// Owned by the signed-in member above the navigation, in memory only.
export type Drafts = Map<Open, LocalDraft>;

export function TaskRow({
  item,
  open,
}: {
  item: { taskNm: string; taskSt: keyof typeof statuses; taskAmt: string; insertDt: string };
  open: () => void;
}) {
  const c = useContext(Palette);
  return (
    <View style={[styles.divider, { borderColor: c.line }]}>
      <Copy kind="label" tone="accent">
        {statuses[item.taskSt]} · {taskDate(item.insertDt)}
      </Copy>
      <Copy kind="heading">{item.taskNm}</Copy>
      <View style={styles.split}>
        <Copy>{formatAmount(item.taskAmt)}원</Copy>
        <Button compact label="상세 보기" accessibilityLabel={`${item.taskNm} 상세 보기`} onPress={open} />
      </View>
    </View>
  );
}

export function Tasks(props: TaskProps) {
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
      <Editor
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

function Editor({
  session,
  selection,
  select,
  revision,
  setWriting,
  writable,
  drafts,
  created,
  setCreated,
  committed,
}: TaskProps & {
  selection: Open;
  created: boolean;
  setCreated: (taskId?: number) => void;
  committed: (message: string) => void;
}) {
  const taskId = selection === 'new' ? undefined : selection;
  const detail = useLoad(
    useCallback(
      async (signal: AbortSignal) => (taskId === undefined ? null : session.detail(taskId, signal)),
      [session, taskId],
    ),
    revision,
  );
  const { data: item, refresh } = detail;
  const [draft, setDraft] = useState(() => drafts.get(selection));
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(!taskId || !!draft);
  const titleRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const amountRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const action = useAction();
  const validate = useValidation();
  usePreventRemove(action.busy, () => {});
  const fields = draft?.fields ?? taskDraft(item ?? undefined);
  const saved = draft?.saved ?? fields;
  // A proxy's 404 says nothing about the task, so only the API's own code may discard the draft.
  const missing = [detail.error, action.error].some((error) => error?.code === 'TASK_404_NOT_FOUND');
  const blocked = action.disabled || detail.pending || !!detail.error || missing;
  function change(patch: Partial<Draft>) {
    const next = { saved, fields: { ...fields, ...patch }, sent: draft?.sent, attempt: new Attempt() };
    drafts.set(selection, next);
    setDraft(next);
    action.clear();
  }
  function cancel() {
    drafts.delete(selection);
    setDraft(undefined);
    action.clear();
    if (!taskId) select(null);
    else setEditing(false);
  }
  function write(remove: boolean) {
    void action.submit(async () => {
      if (remove && taskId) {
        setWriting(true);
        try {
          await session.remove(taskId);
        } finally {
          setWriting(false);
        }
        drafts.delete(taskId);
        committed('업무를 삭제했습니다.');
        select(null);
        return;
      }
      // A field left as stored is neither checked nor sent: a stored amount may exceed the input limit.
      const taskNm =
        taskId && fields.taskNm === saved.taskNm
          ? saved.taskNm
          : validate(checkTitle(fields.taskNm), '제목은 1~200자로 입력해 주세요.', titleRef);
      if (taskNm === undefined) return;
      const taskAmt =
        taskId && fields.taskAmt.trim() === saved.taskAmt
          ? saved.taskAmt
          : validate(checkAmount(fields.taskAmt), '유효한 금액을 입력해 주세요.', amountRef);
      if (taskAmt === undefined) return;
      const body = taskId
        ? taskChanges(saved, { ...fields, taskNm, taskAmt }, draft?.sent)
        : { ...fields, taskNm, taskAmt };
      if (Object.keys(body).length === 0) {
        cancel();
        return;
      }
      const attempt = draft?.attempt ?? new Attempt();
      const next = { saved, fields, sent: body, attempt };
      setDraft(next);
      drafts.set(selection, next);
      setWriting(true);
      try {
        const stored = await session.save(body, taskId ? { taskId } : { key: attempt.id(randomUUID) });
        drafts.delete(selection);
        setDraft(undefined);
        setEditing(false);
        committed(taskId ? '변경 사항을 저장했습니다.' : '');
        if (taskId) refresh();
        else {
          setCreated(stored.taskId);
          select(stored.taskId);
        }
        return '저장했습니다.';
      } finally {
        setWriting(false);
      }
    });
  }
  return (
    <Page>
      <View style={styles.split}>
        <Button label="목록" icon="arrow-left" onPress={() => select(null)} disabled={action.busy} />
        <Copy kind="title">{taskId ? (editing ? '업무 수정' : '업무 상세') : '업무 등록'}</Copy>
      </View>
      {missing ? (
        <Panel>
          <Notice error>업무가 삭제되었거나 더 이상 볼 수 없습니다.</Notice>
          <Button
            label="목록 다시 불러오기"
            onPress={() => {
              drafts.delete(selection);
              committed('목록을 갱신했습니다.');
              select(null);
            }}
          />
        </Panel>
      ) : (
        <>
          <Notice>{created ? '업무를 등록했습니다.' : ''}</Notice>
          <LoadState load={detail} />
          {editing && (!taskId || item || draft) ? (
            <Panel>
              <Field
                label="제목"
                inputRef={titleRef}
                editable={!action.busy}
                value={fields.taskNm}
                onChangeText={(taskNm) => change({ taskNm })}
                placeholder="업무 제목 · 최대 200자"
              />
              <Field
                label="설명"
                multiline
                editable={!action.busy}
                value={fields.taskDesc}
                onChangeText={(taskDesc) => change({ taskDesc })}
              />
              <Field
                label="금액 (원)"
                inputRef={amountRef}
                editable={!action.busy}
                value={fields.taskAmt}
                onChangeText={(taskAmt) => change({ taskAmt })}
                keyboardType="numbers-and-punctuation"
              />
              <Copy kind="label">상태</Copy>
              <Choices
                value={fields.taskSt}
                options={statuses}
                choose={(taskSt) => change({ taskSt })}
                disabled={action.busy}
              />
              <Feedback action={action} />
              <Button
                label={taskId ? '수정 저장' : '등록 저장'}
                primary
                disabled={blocked || !writable}
                onPress={() => write(false)}
              />
              <Button label="취소 · 초안 지우기" disabled={action.busy} onPress={cancel} />
              <Copy kind="label" tone="muted">
                목록으로 돌아가면 이 업무의 초안이 유지됩니다.
              </Copy>
            </Panel>
          ) : (
            item && (
              <Panel>
                <Copy kind="label" tone="accent">
                  {statuses[item.taskSt]} · {taskDate(item.insertDt)}
                </Copy>
                <Copy kind="title">{item.taskNm}</Copy>
                <Copy>{item.taskDesc || '설명이 없습니다.'}</Copy>
                <Copy kind="heading">{formatAmount(item.taskAmt)}원</Copy>
                <Copy tone="muted">
                  태그 · {item.tagJson.join(', ') || '없음'}
                </Copy>
                <Feedback action={action} />
                {confirm ? (
                  <>
                    <Notice error>이 업무를 삭제할까요? 삭제하면 되돌릴 수 없습니다.</Notice>
                    <Button
                      danger
                      label="삭제 확인"
                      disabled={blocked || !writable}
                      onPress={() => write(true)}
                    />
                    <Button
                      label="삭제 취소"
                      disabled={action.busy}
                      onPress={() => {
                        setConfirm(false);
                        action.clear();
                      }}
                    />
                  </>
                ) : (
                  <View style={styles.row}>
                    <Button
                      primary
                      icon="edit-2"
                      label="수정"
                      disabled={blocked}
                      onPress={() => {
                        action.clear();
                        setCreated();
                        setEditing(true);
                      }}
                    />
                    <Button
                      danger
                      icon="trash-2"
                      label="삭제"
                      disabled={blocked || !writable}
                      onPress={() => {
                        setCreated();
                        setConfirm(true);
                      }}
                    />
                  </View>
                )}
              </Panel>
            )
          )}
        </>
      )}
    </Page>
  );
}
