/**
 * 파일명: src/features/tasks/TaskEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-25 업무 등록·상세·수정·삭제와 초안
 */

import { usePreventRemove } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { type TextInput, View } from 'react-native';
import type { Session } from '../../api/session.ts';
import { Attempt } from '../../lib/attempt.ts';
import { useAction, useLoad, useValidation } from '../../lib/hooks.ts';
import { Button, Choices, Copy, Feedback, Field, LoadState, Notice, Page, Panel, styles } from '../../lib/ui.tsx';
import { type Draft, type Drafts, type Open, type Selection, taskChanges, taskDraft } from './drafts.ts';
import { formatAmount } from './taskAmount.ts';
import { taskDate } from './taskDate.ts';
import { checkAmount, checkTitle } from './taskInput.ts';
import { statuses } from './taskStatus.ts';

/** 업무 편집기 계약 */
interface TaskEditorProps {
  /** 회원 세션 */
  session: Session;
  /** 올리면 다시 조회하는 번호 */
  revision: number;
  /** 회원의 저장하지 않은 업무 */
  drafts: Drafts;
  /** 저장·삭제 가능 여부. 복귀 확인 중이거나 실패하면 false */
  writable: boolean;
  /** 등록 또는 업무 번호. 바뀌면 편집기를 새로 만든다. */
  selection: Open;
  /** 목록·등록·상세 전환 */
  select: (selection: Selection) => void;
  /** 저장하는 동안 이동 차단 */
  setWriting: (pending: boolean) => void;
  /** 방금 등록한 업무인지 여부 */
  created: boolean;
  /** 방금 등록한 업무 기록. 생략하면 비운다. */
  setCreated: (taskId?: number) => void;
  /** 저장·삭제 결과를 목록에 남기고 다시 조회 */
  committed: (message: string) => void;
}

/**
 * @description 초안을 보관하며 바뀐 항목만 저장하는 업무 한 건의 화면
 * @param props - 회원 상태와 연 업무
 * @returns 등록·수정 폼, 상세 또는 삭제된 업무 안내
 * @throws 없음
 */
const TaskEditor = ({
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
}: TaskEditorProps) => {
  /* 1. 상수 ======================================================================================================================= */
  const taskId = selection === 'new' ? undefined : selection;

  /* 2. 서버 데이터 ================================================================================================================ */
  const detail = useLoad(
    useCallback(
      async (signal: AbortSignal) => (taskId === undefined ? null : session.detail(taskId, signal)),
      [session, taskId],
    ),
    revision,
  );
  const { data: item, refresh } = detail;

  /* 3. UI·폼 ====================================================================================================================== */
  const [draft, setDraft] = useState(() => drafts.get(selection));
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(!taskId || !!draft);
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const action = useAction();
  const validate = useValidation();
  usePreventRemove(action.busy, () => {});

  /* 5. 함수 ======================================================================================================================= */
  const fields = draft?.fields ?? taskDraft(item ?? undefined);
  const saved = draft?.saved ?? fields;

  /**
   * @description 초안 수정. 내용이 바뀌므로 재시도 키도 새로 만든다.
   * @param patch - 바꾼 항목
   * @returns 없음
   * @throws 없음
   */
  const change = (patch: Partial<Draft>) => {
    const next = { saved, fields: { ...fields, ...patch }, sent: draft?.sent, attempt: new Attempt() };
    drafts.set(selection, next);
    setDraft(next);
    action.clear();
  };

  /**
   * @description 초안을 지우고 상세 또는 목록으로 이동
   * @returns 없음
   * @throws 없음
   */
  const cancel = () => {
    drafts.delete(selection);
    setDraft(undefined);
    action.clear();
    if (!taskId) select(null);
    else setEditing(false);
  };

  /**
   * @description 검증한 초안의 저장 또는 업무 삭제. 실패하면 초안과 재시도 키를 남긴다.
   * @param remove - 삭제 여부
   * @returns 없음
   * @throws 없음
   */
  const write = (remove: boolean) => {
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
      // 손대지 않은 항목은 검사하지도 보내지도 않는다. 저장된 금액은 입력 한도보다 길 수 있다.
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
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  // 프록시의 404로는 업무가 지워졌는지 알 수 없다. 서버의 업무 코드일 때만 초안을 버린다.
  const missing = [detail.error, action.error].some((error) => error?.code === 'TASK_404_NOT_FOUND');
  const blocked = action.disabled || detail.pending || !!detail.error || missing;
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
                    <Button danger label="삭제 확인" disabled={blocked || !writable} onPress={() => write(true)} />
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
};

export { TaskEditor };
