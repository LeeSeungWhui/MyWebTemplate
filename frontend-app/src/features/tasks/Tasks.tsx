/**
 * 파일명: src/features/tasks/Tasks.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-24 업무 목록의 검색·쪽 이동과 편집기 열기
 */

import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { type TextInput, View } from 'react-native';
import type { Session } from '../../api/session.ts';
import { useLoad, useValidation } from '../../lib/hooks.ts';
import { Button, Choices, Copy, Field, LoadState, Notice, Page, Panel, styles } from '../../lib/ui.tsx';
import type { Drafts, Selection } from './drafts.ts';
import { TaskEditor } from './TaskEditor.tsx';
import { TaskRow } from './TaskRow.tsx';
import { checkFilters, defaults, type Filters, sorts } from './taskFilters.ts';
import { statuses } from './taskStatus.ts';

/** 업무 화면 계약 */
interface TasksProps {
  /** 회원 세션 */
  session: Session;
  /** 올리면 다시 조회하는 번호 */
  revision: number;
  /** 회원의 저장하지 않은 업무 */
  drafts: Drafts;
  /** 저장·삭제 가능 여부. 복귀 확인 중이거나 실패하면 false */
  writable: boolean;
  /** 열린 업무. null이면 목록 */
  selection: Selection;
  /** 목록·등록·상세 전환 */
  select: (selection: Selection) => void;
  /** 저장·삭제 뒤 요약도 다시 조회 */
  changed: () => void;
  /** 저장하는 동안 이동 차단 */
  setWriting: (pending: boolean) => void;
}

/**
 * @description 입력 중인 조건과 적용한 조건을 나눈 업무 목록. 업무를 고르면 편집기를 연다.
 * @param props - 회원 상태와 선택한 업무
 * @returns 목록 또는 편집기
 * @throws 없음
 */
const Tasks = (props: TasksProps) => {
  /* 1. 상수 ======================================================================================================================= */
  const { session, revision, selection, select, changed, drafts } = props;

  /* 2. 서버 데이터 ================================================================================================================ */
  const [filters, setFilters] = useState(defaults);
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

  /* 3. UI·폼 ====================================================================================================================== */
  const [draft, setDraft] = useState(defaults);
  const [notice, setNotice] = useState('');
  // 방금 등록한 업무. 상세를 떠나거나 수정·삭제를 시작하면 비운다.
  const [created, setCreated] = useState<number>();
  if (created !== undefined && created !== selection) setCreated(undefined);
  const search = useRef<ComponentRef<typeof TextInput>>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const validate = useValidation();

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 입력한 조건 검사와 첫 쪽부터의 조회
   * @returns 없음
   * @throws 없음
   */
  const apply = () => {
    const next = validate(checkFilters(draft), '검색어를 100자 이하로 입력해 주세요.', search);
    if (next === undefined) return;
    setFilters(next);
    setNotice('');
  };

  /**
   * @description 조건 초기화와 다시 조회
   * @returns 없음
   * @throws 없음
   */
  const reset = () => {
    setDraft(defaults);
    setFilters({ ...defaults });
    setNotice('');
  };

  /**
   * @description 적용 전 조건 수정
   * @param patch - 바꾼 조건
   * @returns 없음
   * @throws 없음
   */
  const edit = (patch: Partial<Filters>) => setDraft((prev) => ({ ...prev, ...patch }));

  /**
   * @description 지난 안내를 지우고 업무 열기
   * @param target - 등록 또는 업무 번호
   * @returns 없음
   * @throws 없음
   */
  const open = (target: Selection) => {
    setNotice('');
    select(target);
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  const filtered = !!(filters.q || filters.taskSt);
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
        <Choices options={{ '': '전체', ...statuses }} value={draft.taskSt} choose={(taskSt) => edit({ taskSt })} />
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
        {[filters.q, filters.taskSt ? statuses[filters.taskSt] : '전체', sorts[filters.sort], `${filters.size}개씩`]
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
};

export { Tasks };
