import { useCallback, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { usePreventRemove } from '@react-navigation/native';
import type { Session } from '../../api/session.ts';
import { Attempt } from '../../lib/attempt.ts';
import { useAction, useLoad, useValidation } from '../../lib/hooks.ts';
import {
  Button,
  Choices,
  Copy,
  Feedback,
  Field,
  LoadState,
  Notice,
  Page,
  Panel,
  styles,
} from '../../lib/ui.tsx';
import { taskChanges, taskDraft, type Draft, type Drafts, type Open, type Selection } from './drafts.ts';
import { formatAmount } from './taskAmount.ts';
import { taskDate } from './taskDate.ts';
import { checkAmount, checkTitle } from './taskInput.ts';
import { statuses } from './taskStatus.ts';

interface TaskEditorProps {
  session: Session;
  revision: number;
  drafts: Drafts;
  writable: boolean;
  selection: Open;
  select: (selection: Selection) => void;
  setWriting: (pending: boolean) => void;
  created: boolean;
  setCreated: (taskId?: number) => void;
  committed: (message: string) => void;
}
export function TaskEditor({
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
}: TaskEditorProps) {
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
                <Copy tone="muted">태그 · {item.tagJson.join(', ') || '없음'}</Copy>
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
